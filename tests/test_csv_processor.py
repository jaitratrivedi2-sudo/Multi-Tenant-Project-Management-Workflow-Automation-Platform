"""Unit and benchmark tests for worksphere_processor package."""

import csv
from datetime import datetime, timedelta, timezone
import inspect
import json
from pathlib import Path
import time
from typing import Any, Iterator

from worksphere_processor import (
    CSVProcessor,
    DataValidator,
    MetricsCalculator,
    ReportGenerator,
)


def _write_task_csv(filepath: Path, rows: list[dict[str, Any]]) -> None:
    """Helper to write task records to a CSV file for tests."""
    fieldnames = [
        "task_id",
        "project_id",
        "org_id",
        "title",
        "status",
        "priority",
        "assignee_id",
        "created_at",
        "updated_at",
        "due_date",
        "completed_at",
    ]
    with filepath.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def test_process_file_streaming(tmp_path: Path) -> None:
    """Verify CSVProcessor.process_file streams lazily in chunks without full load."""
    csv_path = tmp_path / "stream_tasks.csv"
    rows = [
        {
            "task_id": f"task-{idx}",
            "project_id": "proj-1",
            "org_id": "org-1",
            "title": f"Task {idx}",
            "status": "TODO",
            "priority": "MEDIUM",
            "assignee_id": "user-1",
            "created_at": "2026-11-01T09:00:00Z",
            "updated_at": "2026-11-01T09:00:00Z",
            "due_date": "2026-12-01T17:00:00Z",
            "completed_at": "",
        }
        for idx in range(25)
    ]
    _write_task_csv(csv_path, rows)

    processor = CSVProcessor()
    stream = processor.process_file(str(csv_path), chunk_size=10)

    assert inspect.isgenerator(stream)

    first_chunk = next(stream)
    assert first_chunk.chunk_index == 0
    assert len(first_chunk.valid_rows) == 10
    assert first_chunk.error_count == 0

    remaining_chunks = list(stream)
    assert [len(c.valid_rows) for c in remaining_chunks] == [10, 5]
    assert [c.chunk_index for c in remaining_chunks] == [1, 2]


def test_validate_valid_row() -> None:
    """Verify DataValidator accepts valid task rows and valid CSV headers."""
    validator = DataValidator()
    assert validator.validate_csv_headers(
        ["task_id", "project_id", "status", "created_at", "title"]
    )
    assert not validator.validate_csv_headers(["task_id", "project_id", "status"])

    valid_row = {
        "task_id": "task-101",
        "project_id": "proj-api",
        "status": "DONE",
        "priority": "HIGH",
        "created_at": "2026-11-01T10:00:00Z",
        "updated_at": "2026-11-03T12:00:00Z",
        "due_date": "2026-11-05T17:00:00Z",
        "completed_at": "2026-11-03T12:00:00Z",
    }

    result = validator.validate_task_row(valid_row)
    assert result.is_valid is True
    assert result.errors == []

    # Verify tuple-unpacking compatibility
    is_valid, errors = validator.validate_task_row(valid_row)
    assert is_valid is True
    assert errors == []


def test_validate_invalid_row() -> None:
    """Verify DataValidator rejects missing required fields, bad status, and bad dates."""
    validator = DataValidator()

    missing_fields_row = {
        "task_id": "",
        "project_id": "proj-api",
        "status": "UNKNOWN_STATE",
        "created_at": "not-a-date",
    }
    result = validator.validate_task_row(missing_fields_row)

    assert result.is_valid is False
    assert any("task_id" in err for err in result.errors)
    assert any("Invalid status" in err for err in result.errors)
    assert any("created_at" in err for err in result.errors)


def test_overdue_detection(tmp_path: Path) -> None:
    """Verify streaming overdue detection filters out DONE, CANCELLED, and future tasks."""
    ref_date = datetime(2026, 11, 25, 12, 0, 0, tzinfo=timezone.utc)
    csv_path = tmp_path / "overdue_tasks.csv"

    rows = [
        {
            "task_id": "task-overdue-todo",
            "project_id": "proj-1",
            "org_id": "org-1",
            "title": "Overdue todo",
            "status": "TODO",
            "priority": "HIGH",
            "assignee_id": "user-1",
            "created_at": "2026-11-01T09:00:00Z",
            "updated_at": "2026-11-01T09:00:00Z",
            "due_date": "2026-11-20T17:00:00Z",
            "completed_at": "",
        },
        {
            "task_id": "task-overdue-in-progress",
            "project_id": "proj-1",
            "org_id": "org-1",
            "title": "Overdue active",
            "status": "IN_PROGRESS",
            "priority": "URGENT",
            "assignee_id": "user-2",
            "created_at": "2026-11-02T09:00:00Z",
            "updated_at": "2026-11-10T09:00:00Z",
            "due_date": "2026-11-24T17:00:00Z",
            "completed_at": "",
        },
        {
            "task_id": "task-done-past-due",
            "project_id": "proj-1",
            "org_id": "org-1",
            "title": "Completed task",
            "status": "DONE",
            "priority": "MEDIUM",
            "assignee_id": "user-1",
            "created_at": "2026-11-01T09:00:00Z",
            "updated_at": "2026-11-21T09:00:00Z",
            "due_date": "2026-11-20T17:00:00Z",
            "completed_at": "2026-11-21T09:00:00Z",
        },
        {
            "task_id": "task-cancelled",
            "project_id": "proj-1",
            "org_id": "org-1",
            "title": "Cancelled task",
            "status": "CANCELLED",
            "priority": "LOW",
            "assignee_id": "user-3",
            "created_at": "2026-11-01T09:00:00Z",
            "updated_at": "2026-11-05T09:00:00Z",
            "due_date": "2026-11-10T17:00:00Z",
            "completed_at": "",
        },
        {
            "task_id": "task-future",
            "project_id": "proj-1",
            "org_id": "org-1",
            "title": "Upcoming task",
            "status": "TODO",
            "priority": "MEDIUM",
            "assignee_id": "user-1",
            "created_at": "2026-11-20T09:00:00Z",
            "updated_at": "2026-11-20T09:00:00Z",
            "due_date": "2026-12-05T17:00:00Z",
            "completed_at": "",
        },
    ]
    _write_task_csv(csv_path, rows)

    processor = CSVProcessor()
    overdue_stream = processor.get_overdue_tasks(
        str(csv_path), reference_date=ref_date, chunk_size=2
    )
    assert inspect.isgenerator(overdue_stream)
    overdue_ids = [row["task_id"] for row in overdue_stream]
    assert overdue_ids == ["task-overdue-todo", "task-overdue-in-progress"]

    calculator = MetricsCalculator()
    overdue_from_calc = calculator.identify_overdue(rows, ref_date=ref_date)
    assert [row["task_id"] for row in overdue_from_calc] == [
        "task-overdue-todo",
        "task-overdue-in-progress",
    ]


def test_metrics_calculation() -> None:
    """Verify cycle time (avg, median, p90, distribution) and workload metrics."""
    base = datetime(2026, 11, 1, 0, 0, 0, tzinfo=timezone.utc)
    tasks = [
        {
            "task_id": "t-1",
            "assignee_id": "alice",
            "status": "DONE",
            "created_at": base.isoformat(),
            "completed_at": (base + timedelta(days=1)).isoformat(),
            "due_date": (base + timedelta(days=2)).isoformat(),
        },
        {
            "task_id": "t-2",
            "assignee_id": "alice",
            "status": "DONE",
            "created_at": base.isoformat(),
            "completed_at": (base + timedelta(days=2)).isoformat(),
            "due_date": (base + timedelta(days=3)).isoformat(),
        },
        {
            "task_id": "t-3",
            "assignee_id": "bob",
            "status": "DONE",
            "created_at": base.isoformat(),
            "completed_at": (base + timedelta(days=4)).isoformat(),
            "due_date": (base + timedelta(days=5)).isoformat(),
        },
        {
            "task_id": "t-4",
            "assignee_id": "bob",
            "status": "DONE",
            "created_at": base.isoformat(),
            "completed_at": (base + timedelta(days=9)).isoformat(),
            "due_date": (base + timedelta(days=7)).isoformat(),
        },
        {
            "task_id": "t-5",
            "assignee_id": "bob",
            "status": "IN_PROGRESS",
            "created_at": base.isoformat(),
            "due_date": (base + timedelta(days=5)).isoformat(),
        },
    ]

    calculator = MetricsCalculator()
    cycle_report = calculator.calculate_cycle_time(tasks)

    assert cycle_report.sample_size == 4
    assert cycle_report.avg_days == 4.0
    assert cycle_report.median_days == 3.0
    assert cycle_report.p90_days == 7.5
    assert cycle_report.distribution["1-3d"] == 2
    assert cycle_report.distribution["3-7d"] == 1
    assert cycle_report.distribution["7-14d"] == 1

    workload = calculator.calculate_workload(
        tasks, reference_date=base + timedelta(days=10)
    )
    # alice: assigned=2, overdue=0 -> raw 2
    # bob: assigned=3, overdue=1 (t-5) -> raw 3 + 2 = 5
    assert workload["bob"].assigned_tasks == 3
    assert workload["bob"].completed_tasks == 2
    assert workload["bob"].overdue_tasks == 1
    assert workload["bob"].workload_score == 1.0
    assert workload["alice"].workload_score == 0.4


def test_productivity_report() -> None:
    """Verify per-user and aggregate productivity report metrics."""
    base = datetime(2026, 11, 1, 0, 0, 0, tzinfo=timezone.utc)
    tasks = [
        {
            "task_id": "t-1",
            "assignee_id": "alice",
            "status": "DONE",
            "created_at": base.isoformat(),
            "completed_at": (base + timedelta(days=2)).isoformat(),
            "due_date": (base + timedelta(days=3)).isoformat(),
        },
        {
            "task_id": "t-2",
            "assignee_id": "alice",
            "status": "DONE",
            "created_at": base.isoformat(),
            "completed_at": (base + timedelta(days=4)).isoformat(),
            "due_date": (base + timedelta(days=3)).isoformat(),
        },
        {
            "task_id": "t-3",
            "assignee_id": "bob",
            "status": "DONE",
            "created_at": base.isoformat(),
            "completed_at": (base + timedelta(days=6)).isoformat(),
            "due_date": (base + timedelta(days=10)).isoformat(),
        },
        {
            "task_id": "t-4",
            "assignee_id": "bob",
            "status": "TODO",
            "created_at": base.isoformat(),
            "due_date": (base + timedelta(days=2)).isoformat(),
        },
    ]

    calculator = MetricsCalculator()
    report = calculator.calculate_productivity(
        tasks, reference_date=base + timedelta(days=5)
    )

    assert report.total_tasks_completed == 3
    assert report.avg_completion_time_days == 4.0
    assert report.on_time_rate == 66.67
    assert report.tasks_completed_per_user == {"alice": 2, "bob": 1}
    assert report.per_user["alice"].avg_completion_time_days == 3.0
    assert report.per_user["alice"].on_time_rate == 50.0
    assert report.per_user["bob"].on_time_rate == 100.0
    assert report.per_user["bob"].overdue_count == 1


def test_report_generation_csv(tmp_path: Path) -> None:
    """Verify ReportGenerator streams iterable rows to CSV in chunks."""

    def _row_generator() -> Iterator[dict[str, Any]]:
        for idx in range(5):
            yield {"task_id": f"task-{idx}", "status": "DONE", "days": idx + 1}

    output_csv = tmp_path / "out" / "report.csv"
    generator = ReportGenerator()
    rows_written = generator.to_csv(_row_generator(), str(output_csv), chunk_size=2)

    assert rows_written == 5
    assert output_csv.exists()
    with output_csv.open("r", encoding="utf-8") as handle:
        parsed_rows = list(csv.DictReader(handle))
    assert len(parsed_rows) == 5
    assert parsed_rows[0]["task_id"] == "task-0"
    assert parsed_rows[4]["days"] == "5"


def test_report_generation_json(tmp_path: Path) -> None:
    """Verify ReportGenerator writes JSON payloads and summary reports."""
    output_json = tmp_path / "out" / "metrics.json"
    generator = ReportGenerator()
    payload = {
        "org_id": "org-acme",
        "metrics": {"avg_days": 3.5, "on_time_rate": 85.0},
    }
    generator.to_json(payload, str(output_json))

    assert output_json.exists()
    loaded = json.loads(output_json.read_text(encoding="utf-8"))
    assert loaded == payload


def test_large_file_benchmark(tmp_path: Path) -> None:
    """Benchmark streaming processing of 1,000 task rows under 2 seconds."""
    csv_path = tmp_path / "benchmark_1000.csv"
    statuses = ["TODO", "IN_PROGRESS", "DONE", "CANCELLED"]
    priorities = ["LOW", "MEDIUM", "HIGH", "URGENT"]

    rows = [
        {
            "task_id": f"bench-{idx:04d}",
            "project_id": f"proj-{idx % 5}",
            "org_id": "org-bench",
            "title": f"Benchmark task {idx}",
            "status": statuses[idx % len(statuses)],
            "priority": priorities[idx % len(priorities)],
            "assignee_id": f"user-{idx % 10}",
            "created_at": "2026-10-01T09:00:00Z",
            "updated_at": "2026-10-05T12:00:00Z",
            "due_date": "2026-10-10T17:00:00Z",
            "completed_at": "2026-10-05T12:00:00Z" if idx % 4 == 2 else "",
        }
        for idx in range(1000)
    ]
    _write_task_csv(csv_path, rows)

    processor = CSVProcessor()
    start = time.perf_counter()
    summary = processor.process_large_file(str(csv_path), chunk_size=250)
    elapsed = time.perf_counter() - start

    assert summary.total_rows == 1000
    assert summary.valid_rows == 1000
    assert summary.invalid_rows == 0
    assert summary.chunks_processed == 4
    assert elapsed < 2.0
