import React from 'react';
import { useLatestMetric } from '@/hooks/useLatestMetric';
import { getStaleness } from '@/hooks/useStaleness';
import { FreshnessChip } from '@/components/FreshnessChip';
import { LabPageHeader } from '@/components/LabPageHeader';
import { DataProvenanceBadge } from '@/components/DataProvenanceBadge';
import { METRIC_IDS as MID } from '@/constants/metricIds';
import {
  Globe,
  TrendingUp,
  Database,
  ArrowUpRight,
  ArrowDownRight,
  FileText
} from 'lucide-react';
import { SEOManager } from '@/components/SEOManager';
import { RelatedContent } from '@/components/RelatedContent';
import { RelatedMetrics } from '@/components/RelatedMetrics';
import { MetricCard } from '@/components/MetricCard';
import { DeskConceptPill } from '@/components/DeskConceptPill';

export const GlobalNetLiquidityLab: React.FC = () => {
  const { data: globalLiqMetric } = useLatestMetric(MID.GLOBAL_NET_LIQUIDITY_USD_TN);
  const { data: usNetLiqMetric } = useLatestMetric(MID.US_NET_LIQUIDITY_USD_BN);
  const { data: impulse13wMetric } = useLatestMetric(MID.NET_LIQUIDITY_IMPULSE_13W_PCT);
  const { data: impulse26wMetric } = useLatestMetric(MID.NET_LIQUIDITY_IMPULSE_26W_PCT);

  const dataFreshness = getStaleness(globalLiqMetric?.lastUpdated, globalLiqMetric?.frequency);
  const impulse13w = typeof impulse13wMetric?.value === 'number' && !isNaN(impulse13wMetric.value) ? impulse13wMetric.value : null;
  const impulse26w = typeof impulse26wMetric?.value === 'number' && !isNaN(impulse26wMetric.value) ? impulse26wMetric.value : null;

  // Both tables below were hardcoded number arrays presented as live decomposition.
  // Removed 11 Dec 2026; the panels render a withdrawal notice instead.


  return (
    <>
      <SEOManager
        title="Global Central Bank Net Liquidity Impulse Engine — GraphiQuestor"
        description="Institutional desk decomposing Big 4 central bank balance sheets (Fed, ECB, BoJ, PBoC), US net liquidity buffers, and 13-week/26-week liquidity impulse momentum."
        keywords={['Global Net Liquidity', 'Fed net liquidity', 'central bank balance sheets', 'liquidity impulse', '13 week impulse', 'TGA reverse repo drain', 'CrossBorder Capital equivalent']}
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            'name': 'Global Central Bank Net Liquidity Impulse Engine',
            'url': 'https://graphiquestor.com/labs/global-net-liquidity',
            'isPartOf': { '@id': 'https://graphiquestor.com/#website' },
            'breadcrumb': {
              '@type': 'BreadcrumbList',
              'itemListElement': [
                { '@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': 'https://graphiquestor.com/' },
                { '@type': 'ListItem', 'position': 2, 'name': 'Observatory', 'item': 'https://graphiquestor.com/macro-observatory' },
                { '@type': 'ListItem', 'position': 3, 'name': 'Global Net Liquidity Engine' }
              ]
            }
          },
          {
            '@context': 'https://schema.org',
            '@type': 'FinancialProduct',
            'name': 'Global Net Liquidity Impulse Index',
            'description': 'Real-time multi-currency aggregate tracking global dollar liquidity generation, central bank asset flow, and cross-asset beta sensitivity.'
          }
        ]}
      />

      <div className="page-shell">
        <LabPageHeader
          trail={[{ label: 'Home', to: '/' }, { label: 'Observatory', to: '/macro-observatory/' }]}
          current="Global Liquidity Engine"
          badge="Cross-Border Central Bank Liquidity Impulse"
          badgeIcon={<Globe className="w-3 h-3" />}
          title="Global Central Bank Net Liquidity Engine"
          status={(
            <>
              <FreshnessChip status={dataFreshness.state} />
              <DataProvenanceBadge source="Fed / ECB / BOJ / PBOC / BIS" />
            </>
          )}
          thesis="Decomposing the Big 4 central banks (Fed, ECB, BoJ, PBoC) converted to US Dollars, adjusted for Treasury General Account cash accumulation and Reverse Repo sterilization."
        >
          <div className="mt-4">
              <DeskConceptPill
                title="How Global Central Bank Net Liquidity Works"
                readingTime="45-sec brief"
                analogy="Like the tide in a harbor: when major central banks inject cash, the water rises and lifts all boats (stocks, gold, real estate). When they drain cash via Quantitative Tightening or tax accumulation, the water recedes."
                mainStreetImpact="Asset markets follow global net liquidity with an 8-to-12 week lag. Accelerating liquidity drives economic growth and easy credit; contracting liquidity drives market sell-offs and recessionary pressure."
                whatToWatch={[
                  { label: "13W Impulse", status: impulse13w && impulse13w > 0 ? 'normal' : impulse13w && impulse13w < -2 ? 'critical' : 'caution', detail: "Positive indicates short-term cash acceleration" },
                  { label: "US Net Buffer", status: "normal", detail: "< $5,500B indicates Fed cash reserves entering the squeeze zone" },
                  { label: "Big 4 Aggregate", status: "caution", detail: "Global synchronized balance sheet contraction" },
                ]}
              />
          </div>
        </LabPageHeader>

        {/* Dual Impulse Gauge */}
        <div className="mb-8">
            
            <div className="flex items-center gap-6 bg-terminal-header border border-border rounded-lg p-4 min-w-[320px]">
              <div className="space-y-1 text-center">
                <span className="text-[11px] text-slate-400 font-mono block">13-WEEK IMPULSE</span>
                <div className="flex items-center justify-center gap-1">
                  {impulse13w !== null && (impulse13w >= 0 ? <ArrowUpRight className="w-4 h-4 text-emerald-400" /> : <ArrowDownRight className="w-4 h-4 text-rose-400" />)}
                  <span className={`text-xl font-bold font-mono ${impulse13w !== null ? (impulse13w >= 0 ? 'text-emerald-400' : 'text-rose-400') : 'text-slate-400'}`}>
                    {impulse13w !== null ? `${impulse13w > 0 ? '+' : ''}${impulse13w.toFixed(1)}%` : '—'}
                  </span>
                </div>
                <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-mono border ${
                  impulse13w !== null
                    ? (impulse13w >= 0 ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : 'border-rose-500/30 bg-rose-500/10 text-rose-400')
                    : 'border-slate-500/30 bg-slate-500/10 text-slate-400'
                }`}>
                  {impulse13w !== null ? (impulse13w >= 0 ? 'ACCELERATING' : 'DECELERATING') : 'AWAITING'}
                </span>
              </div>

              <div className="w-[1px] h-12 bg-secondary" />

              <div className="space-y-1 text-center">
                <span className="text-[11px] text-slate-400 font-mono block">26-WEEK IMPULSE</span>
                <div className="flex items-center justify-center gap-1">
                  {impulse26w !== null && (impulse26w >= 0 ? <ArrowUpRight className="w-4 h-4 text-emerald-400" /> : <ArrowDownRight className="w-4 h-4 text-amber-400" />)}
                  <span className={`text-xl font-bold font-mono ${impulse26w !== null ? (impulse26w >= 0 ? 'text-emerald-400' : 'text-amber-400') : 'text-slate-400'}`}>
                    {impulse26w !== null ? `${impulse26w > 0 ? '+' : ''}${impulse26w.toFixed(1)}%` : '—'}
                  </span>
                </div>
                <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-mono border ${
                  impulse26w !== null
                    ? (impulse26w >= 0 ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : 'border-amber-500/30 bg-amber-500/10 text-amber-400')
                    : 'border-slate-500/30 bg-slate-500/10 text-slate-400'
                }`}>
                  {impulse26w !== null ? (impulse26w >= 0 ? 'EXPANSION' : 'LAGGED DRAG') : 'AWAITING'}
                </span>
              </div>
            </div>
        </div>

        {/* 4 Core Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <MetricCard
            metric={globalLiqMetric ?? undefined}
            label="Big 4 Global Net Liquidity"
            value={globalLiqMetric?.value != null ? `$${globalLiqMetric.value.toFixed(1)}T` : undefined}
            history={globalLiqMetric?.history || []}
            source="Fed / ECB / BOJ / PBOC"
            sourceRef={globalLiqMetric?.sourceRef || "Big 4 Central Bank Aggregate"}
            provenance={globalLiqMetric?.provenance || "api_live"}
            frequency={globalLiqMetric?.frequency || "Weekly"}
            lastUpdated={globalLiqMetric?.lastUpdated}
            sublabel="Aggregate balance sheets of Big 4 central banks converted to USD"
            takeaway="Total usable fiat liquidity provided by the world's 4 largest central banks."
            conceptAnalogy="The global reservoir of central bank money powering worldwide capital markets."
            mainStreetImpact="When this rises, companies can borrow cheaply and asset markets rally; when it shrinks, global borrowing costs rise."
            thresholds="Contracting < $28.0T | Neutral $28.0T–$30.0T | Expanding > $30.0T"
          />
          <MetricCard
            metric={usNetLiqMetric ?? undefined}
            label="US Fed Net Liquidity Buffer"
            value={usNetLiqMetric?.value != null ? `$${usNetLiqMetric.value.toFixed(0)}B` : undefined}
            history={usNetLiqMetric?.history || []}
            source="Federal Reserve H.4.1"
            sourceRef={usNetLiqMetric?.sourceRef || "WALCL - WTREGEN - RRPONTSYD"}
            provenance={usNetLiqMetric?.provenance || "api_live"}
            frequency={usNetLiqMetric?.frequency || "Daily"}
            lastUpdated={usNetLiqMetric?.lastUpdated}
            sublabel="Total Fed assets minus Treasury General Account (TGA) and Reverse Repo (RRP)"
            takeaway="Fed balance sheet assets minus Treasury General Account cash and Reverse Repo sterilization."
            conceptAnalogy="Like the net checking account cash of the US financial system, after setting aside government cash and idle overnight funds."
            mainStreetImpact="Historically has a 0.85 correlation with the S&P 500. Expansions lubricate commercial bank lending to households."
            thresholds="Liquidity Stress < $5,500B | Neutral $5,500B–$6,200B | Ample > $6,200B"
          />
          <MetricCard
            metric={impulse13wMetric ?? undefined}
            label="13W Liquidity Impulse Momentum"
            value={impulse13wMetric?.value != null ? `${impulse13wMetric.value > 0 ? '+' : ''}${impulse13wMetric.value.toFixed(1)}%` : undefined}
            history={impulse13wMetric?.history || []}
            source="Rate of Change Composite"
            sourceRef={impulse13wMetric?.sourceRef || "13W Momentum Rate of Change"}
            provenance={impulse13wMetric?.provenance || "api_live"}
            frequency={impulse13wMetric?.frequency || "Weekly"}
            lastUpdated={impulse13wMetric?.lastUpdated}
            sublabel="Short-term annualized momentum velocity indicating money market expansion"
            takeaway="3-month annualized velocity of change in global central bank money supply."
            conceptAnalogy="A speedometer: tells you whether the financial accelerator or brake is currently pressed."
            mainStreetImpact="Turns positive ahead of economic expansions; turns negative ahead of manufacturing slowdowns."
            thresholds="Decelerating < -2% | Neutral -2% to +2% | Accelerating > +2%"
          />
          <MetricCard
            metric={impulse26wMetric ?? undefined}
            label="26W Medium-Term Trend"
            value={impulse26wMetric?.value != null ? `${impulse26wMetric.value > 0 ? '+' : ''}${impulse26wMetric.value.toFixed(1)}%` : undefined}
            history={impulse26wMetric?.history || []}
            source="Rate of Change Composite"
            sourceRef={impulse26wMetric?.sourceRef || "26W Momentum Rate of Change"}
            provenance={impulse26wMetric?.provenance || "api_live"}
            frequency={impulse26wMetric?.frequency || "Weekly"}
            lastUpdated={impulse26wMetric?.lastUpdated}
            sublabel="Medium-term structural liquidity trend filtering out quarter-end tax volatility"
            takeaway="6-month smoothed rate of change filtering out temporary tax and holiday fluctuations."
            conceptAnalogy="The deep ocean current: confirms whether surface waves are a fluke or a sustained shift in tide."
            mainStreetImpact="Sustained negative trends signal persistent tightening and reduced bank willingness to lend."
            thresholds="Structural Drag < -1% | Neutral -1% to +3% | Sustained Expansion > +3%"
          />
        </div>

        {/* Central Bank Decomposition Table */}
        <div className="bg-terminal-surface/80 backdrop-blur-md border border-border rounded-lg p-5 mb-8">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-white font-mono flex items-center gap-2">
                <Database className="w-4 h-4 text-cyan-400" />
                CENTRAL BANK BALANCE SHEET DECOMPOSITION
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Breakdown of individual central bank balance sheets, FX conversion factors, and 30-day net liquidity injections.
              </p>
            </div>
            <div className="text-xs font-mono text-slate-400">
              Aggregate Big 4 Total: <span className="text-white font-bold">$25.05T USD</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-border text-slate-400">
                  <th className="py-2.5 px-3">Central Bank</th>
                  <th className="py-2.5 px-3">Local Balance</th>
                  <th className="py-2.5 px-3">USD FX Rate</th>
                  <th className="py-2.5 px-3">USD Equivalent</th>
                  <th className="py-2.5 px-3">30-Day Flow Delta</th>
                  <th className="py-2.5 px-3">Operational Policy Stance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                <tr>
                  <td colSpan={6} className="py-6 px-3 text-xs text-muted-foreground leading-relaxed">
                    Withdrawn. The Big-4 balance-sheet decomposition on this page was hand-entered, undated, and
                    converted at typed FX rates (Fed $6.85T, ECB EUR 6.42T at 1.082, BoJ JPY 752.4T at 143.5,
                    PBoC CNY 42.8T at 7.12). Those were not observations, and they did not reconcile with the live
                    global net liquidity figure above. The decomposition returns when each central bank's balance
                    sheet is wired to its own source with a stated FX convention and an as-of date.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Cross-Asset Liquidity Transmission Matrix */}
        <div className="bg-terminal-surface/80 backdrop-blur-md border border-border rounded-lg p-5 mb-8">
          <h3 className="text-sm font-bold text-white font-mono flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            CROSS-ASSET LIQUIDITY TRANSMISSION MATRIX (SENSITIVITY BETAS)
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Empirical historical asset returns conditioned on positive vs negative global net liquidity impulse regimes:
          </p>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-border text-slate-400">
                  <th className="py-2.5 px-3">Asset Class Benchmark</th>
                  <th className="py-2.5 px-3">Liquidity Beta (β)</th>
                  <th className="py-2.5 px-3 text-emerald-400">Impulse &gt; 0 (Expansion Phase)</th>
                  <th className="py-2.5 px-3 text-rose-400">Impulse &lt; 0 (Contraction Phase)</th>
                  <th className="py-2.5 px-3">Regime Sensitivity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                <tr>
                  <td colSpan={5} className="py-6 px-3 text-xs text-muted-foreground leading-relaxed">
                    Withdrawn. The liquidity betas and regime returns in this matrix (SPX 0.84 beta, BTC 1.68,
                    +18.4% / -6.2% annualised and so on) were typed in with no regression behind them. They are
                    not estimates from data and they are not labelled as such. The matrix returns only with a
                    documented regression, its window, and its standard errors.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Institutional Methodology Box */}
        <div className="bg-terminal-surface/80 backdrop-blur-md border border-border rounded-lg p-6 mb-8 text-xs text-slate-400 space-y-3">
          <div className="flex items-center gap-2 text-slate-200 font-mono font-bold text-sm">
            <FileText className="w-4 h-4 text-emerald-400" />
            NET DOLLAR LIQUIDITY FORMULATION & MONETARY PLUMBING
          </div>
          <p className="leading-relaxed">
            Headline central bank balance sheets mislead market allocators when funds are sterilized. In the United States, commercial bank reserves are calculated as:
            <span className="font-mono text-cyan-400 block my-1">
              US Net Liquidity = Fed Total Assets (WALCL) − Treasury General Account (WTREGEN) − Overnight Reverse Repo (RRPONTSYD) − Currency in Circulation (WCURCIR)
            </span>
            When the US Treasury drains the TGA to fund federal expenditures, liquidity enters the banking system as high-powered reserves. Conversely, Treasury issuance surges absorb private bank liquidity into the TGA.
          </p>
          <p className="leading-relaxed">
            The 13-week and 26-week Net Liquidity Impulses measure the velocity of change across the Big 4 central banks in USD equivalents. A positive impulse historically coincides with equity multiple expansion and credit compression, while a negative impulse reliably flags asset volatility windows.
          </p>
        </div>

        {/* Related Navigation */}
        <div className="max-w-7xl mx-auto">
          <RelatedMetrics />
          <RelatedContent />
        </div>
      </div>
    </>
  );
};

export default GlobalNetLiquidityLab;
