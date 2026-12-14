'use client';

import React, { useMemo, useState } from 'react';
import { format, subDays } from 'date-fns';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  RadialBar,
  RadialBarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/LoadingSpinner';
import { useAnalytics } from '@/hooks/useApi';

type PresetRange = '7d' | '30d' | '90d';

export default function AnalyticsPage() {
  const [preset, setPreset] = useState<PresetRange>('30d');
  const [startDate, setStartDate] = useState(() =>
    format(subDays(new Date(), 30), 'yyyy-MM-dd')
  );
  const [endDate, setEndDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));

  const { data, isLoading } = useAnalytics({ startDate, endDate });

  const applyPreset = (range: PresetRange) => {
    setPreset(range);
    const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
    setStartDate(format(subDays(new Date(), days), 'yyyy-MM-dd'));
    setEndDate(format(new Date(), 'yyyy-MM-dd'));
  };

  const deliveryGaugeData = useMemo(() => {
    const rate = data?.deliveryPerformance?.onTimeRate ?? 0;
    return [
      {
        name: 'On-Time Delivery',
        value: rate,
        fill: rate >= 80 ? '#16a34a' : rate >= 60 ? '#f59e0b' : '#dc2626',
      },
    ];
  }, [data]);

  const hasData =
    data &&
    (data.projectHealth.length > 0 ||
      data.workload.length > 0 ||
      data.completionTrend.length > 0 ||
      data.cycleTime.length > 0);

  return (
    <div className="space-y-6">
      {/* Header & Date Range Picker */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-secondary-900 dark:text-white">
            Analytics
          </h1>
          <p className="text-sm text-secondary-500">
            Delivery velocity, team workload balance, and project health insights.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-secondary-200 bg-card p-2">
          <div className="flex items-center gap-1 border-r border-secondary-200 pr-2">
            {(['7d', '30d', '90d'] as PresetRange[]).map((range) => (
              <Button
                key={range}
                size="sm"
                variant={preset === range ? 'primary' : 'ghost'}
                onClick={() => applyPreset(range)}
              >
                {range.toUpperCase()}
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-2 px-1 text-xs">
            <Calendar className="h-4 w-4 text-secondary-400" />
            <input
              type="date"
              aria-label="Start date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-md border border-secondary-200 px-2 py-1 text-xs text-secondary-800"
            />
            <span className="text-secondary-400">to</span>
            <input
              type="date"
              aria-label="End date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-md border border-secondary-200 px-2 py-1 text-xs text-secondary-800"
            />
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Card key={i}>
              <CardHeader>
                <Skeleton className="h-5 w-48" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-72 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : !hasData ? (
        <EmptyState
          icon={<TrendingUp className="h-6 w-6" />}
          title="No analytics metrics available yet"
          description="Metrics will populate once tasks and projects have activity within the selected date range."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* 1. Project Health Chart */}
          <Card>
            <CardHeader>
              <CardTitle>Project Health</CardTitle>
              <CardDescription>
                Task status breakdown across active projects
              </CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.projectHealth}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="project" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="onTrack" name="On Track" stackId="a" fill="#22c55e" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="atRisk" name="At Risk" stackId="a" fill="#f59e0b" />
                  <Bar dataKey="delayed" name="Delayed" stackId="a" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 2. Workload Distribution */}
          <Card>
            <CardHeader>
              <CardTitle>Workload Distribution</CardTitle>
              <CardDescription>
                Assigned vs completed tasks across team members
              </CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={data.workload}>
                  <PolarGrid stroke="#e2e8f0" />
                  <PolarAngleAxis dataKey="member" tick={{ fontSize: 11 }} />
                  <PolarRadiusAxis tick={{ fontSize: 10 }} />
                  <Radar
                    name="Assigned"
                    dataKey="assigned"
                    stroke="#4f46e5"
                    fill="#4f46e5"
                    fillOpacity={0.3}
                  />
                  <Radar
                    name="Completed"
                    dataKey="completed"
                    stroke="#16a34a"
                    fill="#16a34a"
                    fillOpacity={0.3}
                  />
                  <Legend />
                  <Tooltip />
                </RadarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 3. Task Completion Trend */}
          <Card>
            <CardHeader>
              <CardTitle>Task Completion Trend</CardTitle>
              <CardDescription>
                Tasks created vs completed over time
              </CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.completionTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="created"
                    name="Created"
                    stroke="#6366f1"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="completed"
                    name="Completed"
                    stroke="#16a34a"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 4. Cycle Time Distribution */}
          <Card>
            <CardHeader>
              <CardTitle>Cycle Time Distribution</CardTitle>
              <CardDescription>
                Duration from task start to completion
              </CardDescription>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.cycleTime}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="range" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar
                    dataKey="count"
                    name="Tasks"
                    fill="#4f46e5"
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* 5. Delivery Performance Gauge */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Delivery Performance</CardTitle>
              <CardDescription>
                On-time delivery rate against workspace SLA target
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-3">
                <div className="relative h-60">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadialBarChart
                      cx="50%"
                      cy="65%"
                      innerRadius="65%"
                      outerRadius="95%"
                      startAngle={180}
                      endAngle={0}
                      barSize={18}
                      data={deliveryGaugeData}
                    >
                      <RadialBar
                        background={{ fill: '#e2e8f0' }}
                        dataKey="value"
                        cornerRadius={10}
                      />
                    </RadialBarChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-x-0 bottom-12 text-center">
                    <p className="text-3xl font-bold text-secondary-900">
                      {data.deliveryPerformance.onTimeRate}%
                    </p>
                    <p className="text-xs text-secondary-500">On-Time Rate</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 md:col-span-2">
                  <div className="rounded-xl border border-secondary-200 bg-secondary-50/70 p-4">
                    <p className="text-xs font-medium text-secondary-500">SLA Target</p>
                    <p className="mt-1 text-2xl font-bold text-secondary-900">
                      {data.deliveryPerformance.targetRate}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-secondary-200 bg-secondary-50/70 p-4">
                    <p className="text-xs font-medium text-secondary-500">
                      Delivered Tasks
                    </p>
                    <p className="mt-1 text-2xl font-bold text-secondary-900">
                      {data.deliveryPerformance.totalDelivered}
                    </p>
                  </div>
                  <div className="rounded-xl border border-secondary-200 bg-secondary-50/70 p-4">
                    <p className="text-xs font-medium text-secondary-500">
                      Avg Cycle Time
                    </p>
                    <p className="mt-1 text-2xl font-bold text-secondary-900">
                      {data.deliveryPerformance.avgCycleDays}d
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
