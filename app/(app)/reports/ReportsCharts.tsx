// app/(app)/reports/ReportsCharts.tsx
// Client component that renders the four report charts with Recharts.
// Recharts renders to SVG in the browser, so this has to be "use client".
// All the number-crunching already happened on the server (see page.tsx);
// this file only receives ready-made datasets and draws them.
//
// Palette: strictly greyscale to match the rest of the app -- black for
// the primary series, mid-grey for the secondary (e.g. email vs sms),
// light grey for gridlines/axes. No color anywhere.
"use client";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';

// Greyscale tokens reused across every chart.
const INK = '#000000'; // primary series
const MID = '#9ca3af'; // secondary series (gray-400)
const GRID = '#e5e7eb'; // gridlines (gray-200)
const AXIS = '#6b7280'; // axis labels (gray-500)

interface ReportsChartsProps {
  leadsPerWeek: { week: string; leads: number }[];
  dealsByStage: { stage: string; deals: number }[];
  messagesPerWeek: { week: string; sms: number; email: number }[];
  conversionRate: number;
  convertedCount: number;
  totalContacts: number;
  finalStageName: string | null;
}

// Shared tooltip styling so hover cards are monochrome too.
const tooltipStyle = {
  contentStyle: {
    borderRadius: 8,
    border: '1px solid #e5e7eb',
    fontSize: 12,
  },
} as const;

// Small reusable card wrapper for each chart.
function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-black mb-4">{title}</h2>
      <div className="h-64">{children}</div>
    </div>
  );
}

export default function ReportsCharts({
  leadsPerWeek,
  dealsByStage,
  messagesPerWeek,
  conversionRate,
  convertedCount,
  totalContacts,
  finalStageName,
}: ReportsChartsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Leads added per week -- line chart */}
      <ChartCard title="Leads Added per Week (last 8 weeks)">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={leadsPerWeek} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="week" tick={{ fontSize: 11, fill: AXIS }} stroke={GRID} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: AXIS }} stroke={GRID} />
            <Tooltip {...tooltipStyle} />
            <Line
              type="monotone"
              dataKey="leads"
              stroke={INK}
              strokeWidth={2}
              dot={{ r: 3, fill: INK }}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* 2. Deals by pipeline stage -- bar chart */}
      <ChartCard title="Deals by Pipeline Stage">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={dealsByStage} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="stage" tick={{ fontSize: 11, fill: AXIS }} stroke={GRID} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: AXIS }} stroke={GRID} />
            <Tooltip {...tooltipStyle} cursor={{ fill: '#f3f4f6' }} />
            <Bar dataKey="deals" fill={INK} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* 3. Messages sent per week by channel -- stacked bar */}
      <ChartCard title="Messages Sent per Week by Channel">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={messagesPerWeek} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="week" tick={{ fontSize: 11, fill: AXIS }} stroke={GRID} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: AXIS }} stroke={GRID} />
            <Tooltip {...tooltipStyle} cursor={{ fill: '#f3f4f6' }} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {/* stackId ties the two bars into one stacked column per week */}
            <Bar dataKey="sms" stackId="msgs" name="SMS" fill={INK} />
            <Bar dataKey="email" stackId="msgs" name="Email" fill={MID} />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      {/* 4. Conversion rate -- single headline stat (a chart would be
          overkill for one percentage). Shows the % plus the raw fraction. */}
      <ChartCard title="Conversion Rate">
        <div className="h-full flex flex-col items-center justify-center text-center">
          <div className="text-5xl font-semibold text-black tracking-tight">
            {conversionRate}%
          </div>
          <p className="text-sm text-gray-500 mt-2">
            {convertedCount} of {totalContacts} contacts reached
            {finalStageName ? ` "${finalStageName}"` : ' the final stage'}
          </p>
        </div>
      </ChartCard>
    </div>
  );
}
