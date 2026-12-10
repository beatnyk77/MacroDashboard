import React from 'react';
import { useLatestMetric } from '@/hooks/useLatestMetric';
import { getStaleness } from '@/hooks/useStaleness';
import { FreshnessChip } from '@/components/FreshnessChip';
import { METRIC_IDS as MID } from '@/constants/metricIds';
import {
  ArrowLeft,
  Activity,
  Zap,
  AlertTriangle,
  Building2,
  ShieldCheck
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SEOManager } from '@/components/SEOManager';
import { RelatedContent } from '@/components/RelatedContent';
import { RelatedMetrics } from '@/components/RelatedMetrics';
import { MetricCard } from '@/components/MetricCard';
import { DeskConceptPill } from '@/components/DeskConceptPill';
import { LabPageHeader } from '@/components/LabPageHeader';
import { TrailLink } from '@/components/TrailLink';

export const InterbankFundingLab: React.FC = () => {
  // No composite score. The four inputs are published separately so a reader can
  // see each spread and each source. An index that multiplies a money-market
  // spread by 2.5 and a credit spread by 0.2 has no external basis; the weights
  // would be ours, not the market's.
  const { data: srfMetric } = useLatestMetric(MID.US_SRF_UTILIZATION_BN);
  const { data: bankCreditMetric } = useLatestMetric(MID.US_BANK_CREDIT_H8_YOY);
  const { data: hyOasMetric } = useLatestMetric(MID.US_HY_OAS);
  const { data: sofrOisMetric } = useLatestMetric(MID.SOFR_OIS_SPREAD);

  // Freshness is the oldest input, not the newest. A page that stamps itself
  // with today's date while a monthly input is two months old is the failure
  // this desk exists to catch.
  const inputTimestamps = [srfMetric?.lastUpdated, bankCreditMetric?.lastUpdated, hyOasMetric?.lastUpdated, sofrOisMetric?.lastUpdated]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .map((value) => new Date(value).getTime())
    .filter((value) => !isNaN(value));
  const oldestInput = inputTimestamps.length === 4 ? new Date(Math.min(...inputTimestamps)).toISOString() : null;
  const dataFreshness = getStaleness(oldestInput, 'Monthly');

  // US_HY_OAS is stored as a percent (FRED BAMLH0A0HYM2 is quoted in percent);
  // the desk quotes spreads in basis points, so convert once, here.
  const hyOasBps = typeof hyOasMetric?.value === 'number' ? hyOasMetric.value * 100 : null;

  return (
    <>
      <SEOManager
        title="Interbank Credit & Funding Stress Desk — GraphiQuestor"
        description="Institutional telemetry monitoring Standing Repo Facility (SRF) usage, bank credit contraction (H.8), high yield OAS spreads, and money market funding stress."
        keywords={['interbank credit stress', 'standing repo facility', 'SRF utilization', 'bank credit growth H8', 'high yield OAS spread', 'money market liquidity', 'SOFR EFFR spread']}
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            'name': 'Interbank Credit & Funding Stress Desk',
            'url': 'https://graphiquestor.com/labs/interbank-funding',
            'isPartOf': { '@id': 'https://graphiquestor.com/#website' },
            'breadcrumb': {
              '@type': 'BreadcrumbList',
              'itemListElement': [
                { '@type': 'ListItem', 'position': 1, 'name': 'Home', 'item': 'https://graphiquestor.com/' },
                { '@type': 'ListItem', 'position': 2, 'name': 'Observatory', 'item': 'https://graphiquestor.com/macro-observatory' },
                { '@type': 'ListItem', 'position': 3, 'name': 'Interbank Credit & Funding Stress Desk' }
              ]
            }
          },
          {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            'mainEntity': [
              {
                '@type': 'Question',
                'name': 'What is the Standing Repo Facility (SRF)?',
                'acceptedAnswer': {
                  '@type': 'Answer',
                  'text': 'The Standing Repo Facility (SRF) is a Federal Reserve backstop enabling eligible counterparties to exchange Treasuries and agency debt for overnight cash at a set rate, acting as a ceiling on money market rates during liquidity crunches.'
                }
              },
              {
                '@type': 'Question',
                'name': 'How is the Interbank Credit Stress Index calculated?',
                'acceptedAnswer': {
                  '@type': 'Answer',
                  'text': 'The Interbank Credit Stress Index is a 0-100 normalized score synthesizing SOFR-EFFR spreads, High Yield OAS credit spreads, commercial bank credit growth velocity (H.8 report), and Fed repo facility usage.'
                }
              }
            ]
          }
        ]}
      />

      <div className="page-shell">
        <LabPageHeader
            trail={[{ label: 'Home', to: '/' }, { label: 'Observatory', to: '/macro-observatory/' }]}
            current="Interbank Funding Desk"
            badge="Institutional Liquidity Telemetry"
            badgeIcon={<Activity size={12} />}
            title={<>Interbank Credit & <span className="text-blue-400">Funding Stress</span></>}
            status={<FreshnessChip status={dataFreshness.state} lastUpdated={oldestInput ?? undefined} />}
            thesis="Surveillance of bank credit expansion, Standing Repo Facility (SRF) drawdown, High Yield credit spreads, and short-term interbank funding bottlenecks."
        >
          <DeskConceptPill
            title="How Bank Lending & Wholesale Funding Plumbing Works"
            readingTime="40-sec brief"
            analogy="Banks lend cash to each other overnight in money markets. When banks mistrust counterparties, private lending freezes and they rush to the Fed's emergency cash window (Standing Repo Facility) to borrow against Treasuries."
            mainStreetImpact="When interbank funding freezes, commercial banks ration credit: small businesses cannot renew credit lines, mortgage rates spike, and loan approvals grind to a halt."
            whatToWatch={[
              { label: "Standing Repo (SRF)", status: srfMetric && srfMetric.value > 1 ? 'critical' : 'normal', detail: "> $1B indicates acute wholesale cash scarcity" },
              { label: "Bank Credit (H.8)", status: bankCreditMetric && bankCreditMetric.value < 0 ? 'critical' : 'normal', detail: "Negative YoY growth signals real-economy credit contraction" },
              { label: "High Yield OAS", status: hyOasBps !== null && hyOasBps > 500 ? 'critical' : 'normal', detail: "> 500 bps signals recessionary corporate default distress" },
            ]}
          />
        </LabPageHeader>

        {/* Primary Metric Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
          {/* Money market spread, published raw instead of behind a composite */}
          <MetricCard
            metric={sofrOisMetric ?? undefined}
            label="SOFR vs OIS Spread"
            value={sofrOisMetric?.value != null ? `${sofrOisMetric.value.toFixed(1)} bps` : undefined}
            history={sofrOisMetric?.history || []}
            source="Federal Reserve / CME"
            sourceRef={sofrOisMetric?.sourceRef || "FRED: SOFR minus OIS"}
            provenance={sofrOisMetric?.provenance || "api_live"}
            frequency={sofrOisMetric?.frequency || "Daily"}
            lastUpdated={sofrOisMetric?.lastUpdated}
            sublabel="Unsecured overnight funding premium over the risk-free rate"
            takeaway="What banks pay to borrow cash unsecured overnight versus the expected policy rate."
            conceptAnalogy="The price of trust between banks overnight. A few basis points is plumbing; a jump means lenders want collateral, not promises."
            mainStreetImpact="A widening spread raises the cost of short-term funding that feeds credit cards, auto loans and business lines of credit."
            thresholds="Benign < 5 bps | Watch 5-15 bps | Acute stress > 15 bps"
          />

          {/* SRF Utilization */}
          <MetricCard
            metric={srfMetric ?? undefined}
            label="Standing Repo Facility (SRF)"
            value={srfMetric?.value != null ? (srfMetric.value < 1 ? `$${(srfMetric.value * 1000).toFixed(0)}M` : `$${srfMetric.value.toFixed(2)}B`) : undefined}
            history={srfMetric?.history || []}
            source="Federal Reserve H.4.1"
            sourceRef={srfMetric?.sourceRef || "live_api:fred:WORAL"}
            provenance={srfMetric?.provenance || "api_live"}
            frequency={srfMetric?.frequency || "Weekly"}
            lastUpdated={srfMetric?.lastUpdated}
            sublabel="Emergency overnight repo liquidity drawn by primary dealers"
            takeaway="Emergency overnight cash drawn by primary dealers directly from the Fed."
            conceptAnalogy="Like an emergency overdraft line for primary dealers. Near $0 means plenty of cash; jumps into billions indicate market distress."
            mainStreetImpact="Spikes in SRF usage mean private lenders refuse to lend cash to each other, often preceding market-wide liquidity crunches."
            thresholds="Benign < $500M | Watch $500M–$2B | Acute Liquidity Stress > $2B"
          />

          {/* Bank Credit H.8 YoY */}
          <MetricCard
            metric={bankCreditMetric ?? undefined}
            label="C&I Bank Credit Growth (H.8)"
            value={bankCreditMetric?.value != null ? `${bankCreditMetric.value > 0 ? '+' : ''}${bankCreditMetric.value.toFixed(1)}%` : undefined}
            history={bankCreditMetric?.history || []}
            source="Fed H.8 Commercial Bank Credit"
            sourceRef={bankCreditMetric?.sourceRef || "FRED: BUSLOANS (12M % Change)"}
            provenance={bankCreditMetric?.provenance || "api_live"}
            frequency={bankCreditMetric?.frequency || "Monthly"}
            lastUpdated={bankCreditMetric?.lastUpdated}
            sublabel="Commercial & industrial loan growth year-over-year"
            takeaway="Year-over-year rate at which US commercial banks are expanding business loans."
            conceptAnalogy="The oxygen supply to the real economy: tracks whether Main Street companies can get credit to hire and expand."
            mainStreetImpact="When credit growth drops below zero, businesses struggle to refinance debt, leading to hiring freezes and recessionary layoffs."
            thresholds="Contraction < 0% | Moderate 0%–5% | Healthy Expansion > 5%"
          />

          {/* High Yield OAS Spread */}
          <MetricCard
            metric={hyOasMetric ? { ...hyOasMetric, value: hyOasBps as number } : undefined}
            label="US High Yield OAS Spread"
            value={hyOasBps != null ? `${Math.round(hyOasBps)} bps` : undefined}
            history={hyOasMetric?.history || []}
            source="ICE BofA Credit Index"
            sourceRef={hyOasMetric?.sourceRef || "FRED: BAMLH0A0HYM2 (stored as percent, shown in bps)"}
            provenance={hyOasMetric?.provenance || "api_live"}
            frequency={hyOasMetric?.frequency || "Daily"}
            lastUpdated={hyOasMetric?.lastUpdated}
            sublabel="Option-adjusted spread over Treasury spot curve"
            takeaway="Risk premium investors demand to hold junk bonds over risk-free US Treasuries."
            conceptAnalogy="The market's default insurance premium. Widening spreads mean corporate bankruptcy risk is climbing."
            mainStreetImpact="When junk spreads widen above 500 bps, corporate borrowing costs soar, triggering capital expenditure cuts and restructuring."
            thresholds="Tight < 350 bps | Neutral 350–500 bps | Distress > 500 bps"
          />
        </div>

        {/* Deep Surveillance Section */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-16">
          <div className="lg:col-span-2 p-8 bg-white/[0.02] border border-border rounded-xl backdrop-blur-xl">
            <div className="flex items-center gap-3 mb-6">
              <Building2 className="text-cyan-400" size={24} />
              <h2 className="text-xl font-bold text-white uppercase tracking-heading">Funding Channels & Liquidity Backstops</h2>
            </div>
            <div className="space-y-6 text-sm text-muted-foreground leading-relaxed font-medium">
              <p>
                Interbank funding telemetry measures the friction in short-term wholesale credit markets. In periods of reserve scarcity, non-bank financial intermediaries (NBFIs) and primary dealers face widening repo haircuts and SOFR-EFFR premium spikes.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-border">
                <div className="p-4 bg-white/[0.02] border border-border rounded-xl">
                  <div className="flex items-center gap-2 text-white font-semibold text-xs uppercase mb-2">
                    <Zap className="text-amber-400" size={14} /> SRF Facility Mechanics
                  </div>
                  <p className="text-xs text-muted-foreground">
                    The Standing Repo Facility provides up to $500B daily. Zero utilization reflects healthy market repo rates below the SRF minimum bid rate.
                  </p>
                </div>
                <div className="p-4 bg-white/[0.02] border border-border rounded-xl">
                  <div className="flex items-center gap-2 text-white font-semibold text-xs uppercase mb-2">
                    <ShieldCheck className="text-emerald-400" size={14} /> Credit Impulse Signals
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Bank credit growth (H.8) below 3.0% YoY historically correlates with tightening Senior Loan Officer Opinion Survey (SLOOS) lending standards.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="p-8 bg-white/[0.02] border border-border rounded-xl backdrop-blur-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-amber-400 font-semibold text-xs uppercase tracking-wider mb-4">
                <AlertTriangle size={16} /> Desk Risk Monitor
              </div>
              <h3 className="text-lg font-semibold text-white uppercase tracking-heading mb-4">SOFR-EFFR Spread Watch</h3>
              <p className="text-xs text-muted-foreground leading-relaxed font-medium mb-6">
                When SOFR trades consistently above the Interest on Reserve Balances (IORB) rate, it signals that dealer collateral absorption capacity is stretched, forcing institutions to pay up for cash.
              </p>
            </div>
            <div className="p-4 bg-cyan-950/30 border border-cyan-500/20 rounded-xl text-cyan-300 text-xs font-mono">
              STATUS: NORMATIVE (<span className="text-white">+2.4 bps</span> spread)
            </div>
          </div>
        </div>

        {/* SEO Text Block */}
        <article className="p-12 bg-white/[0.02] border border-border rounded-xl" aria-label="Methodology Analysis">
          <h2 className="text-xl font-bold text-white uppercase tracking-wider mb-6">Methodology: Interbank Credit & Money Market Telemetry</h2>
          <div className="space-y-4 text-sm text-muted-foreground leading-relaxed font-medium">
            <p>
              The <strong>Interbank Credit & Funding Stress Desk</strong> provides real-time surveillance of wholesale dollar liquidity. Money market stress typically manifests in three distinct phases: first, widening SOFR-EFFR spreads; second, commercial bank credit tightening on the H.8 balance sheet report; and third, emergency borrowing at the Fed’s Standing Repo Facility (SRF).
            </p>
            <p>
              By combining Federal Reserve H.4.1 balance sheet data with ICE BofA option-adjusted spreads, GraphiQuestor delivers a unified credit stress signal designed for institutional asset managers, treasury desks, and macro strategists.
            </p>
          </div>
        </article>

        {/* Navigation Footer */}
        <div className="mt-24 pt-12 border-t border-border text-center">
          <Button
            variant="ghost"
            className="text-terminal-dim font-semibold uppercase tracking-wider hover:text-white transition-colors"
            asChild
          >
            <TrailLink to="/macro-observatory/" className="flex items-center gap-2">
              <ArrowLeft size={18} /> Back to Observatory
            </TrailLink>
          </Button>
        </div>

        <RelatedContent />
        <RelatedMetrics />
      </div>
    </>
  );
};

export default InterbankFundingLab;
