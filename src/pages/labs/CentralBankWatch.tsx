import React from 'react';
import { SEOManager } from '@/components/SEOManager';
import { RelatedContent } from '@/components/RelatedContent';
import { RelatedMetrics } from '@/components/RelatedMetrics';
import { SectionErrorBoundary } from '@/components/SectionErrorBoundary';
import { LabPageHeader } from '@/components/LabPageHeader';
import { DataProvenanceBadge } from '@/components/DataProvenanceBadge';
import { TrailLink } from '@/components/TrailLink';
import { useCbMeetings } from '@/hooks/useCbMeetings';
import { BANKS } from '@/lib/cbWatch';
import { CentralBankCard } from '@/features/cbwatch/CentralBankCard';

const faqItems = [
    { question: 'Why are there no hike, hold or cut probabilities?', answer: 'Market-implied probabilities come from licensed futures data. GraphiQuestor shows the Fed SEP median path and a published Taylor rule on public inputs instead, each with its source and date.' },
    { question: 'Is broad money comparable across banks?', answer: 'No. Each bank reports a different aggregate: M2 for the US, Japan, China and the euro area, M3 for India and M4ex for the UK. Each card names its aggregate and currency.' },
    { question: 'Where does the gold data come from?', answer: 'IMF International Reserves and Foreign Currency Liquidity (IRFCL) template, self-reported by each country, converted from fine troy ounces to tonnes. World Gold Council data is not used. The euro area figure is the Eurosystem total.' },
    { question: 'How are meeting dates checked?', answer: 'Dates are read from each bank\'s own published calendar and re-verified every Monday. A date that disappears from the source is flagged. The PBoC has no meeting calendar: its monthly event is the Loan Prime Rate fixing on the 20th, moved to the next weekday, with public holidays not modelled.' },
];

export const CentralBankWatch: React.FC = () => {
    const { data: meetings, isLoading, isError } = useCbMeetings();
    return (
        <>
            <SEOManager
                title="Central Bank Watch: Fed, ECB, BoJ, BoE, RBI, PBoC"
                description="Next decision dates, policy rates, a published Taylor-rule model rate, broad money and official gold for six central banks. Every number shows its source and date."
                keywords={['central bank calendar', 'central bank watch', 'Fed ECB BoJ BoE RBI PBoC', 'policy rates', 'central bank gold', 'broad money']}
                jsonLd={[{
                    '@context': 'https://schema.org', '@type': 'Dataset', name: 'Central Bank Watch',
                    description: 'Policy rates, decision calendars, broad money and official gold reserves for six central banks, with sources.',
                    url: 'https://graphiquestor.com/labs/central-bank-watch', isAccessibleForFree: true,
                    creator: { '@type': 'Organization', name: 'GraphiQuestor' },
                }, {
                    '@context': 'https://schema.org', '@type': 'FAQPage',
                    mainEntity: faqItems.map(({ question, answer }) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })),
                }]}
            />
            <div className="page-shell space-y-12">
                <LabPageHeader
                    trail={[{ label: 'Home', to: '/' }, { label: 'Labs', to: '/labs/' }]}
                    current="Central Bank Watch"
                    badge="Central Banks"
                    title={<>Central Bank <span className="text-blue-400">Watch</span></>}
                    status={<DataProvenanceBadge source="FRED · ECB · BoE · BoJ · IMF · RBI" methodology="Each figure shows its own source and as-of date" />}
                    thesis="Six central banks: when they next decide, where policy stands against a published rule, how much broad money and gold sit behind them. No market odds. Every number carries its source and date."
                />

                {isError && (
                    <div role="alert" className="p-4 border border-border rounded-lg text-sm font-mono text-terminal-dim">
                        Meeting calendar unavailable. Rates, money and gold below load independently.
                    </div>
                )}

                <section aria-label="Bank cards">
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {BANKS.map((bank) => (
                            <SectionErrorBoundary key={bank.code} name={`${bank.name} card`}>
                                <CentralBankCard bank={bank} meetings={meetings} meetingsLoading={isLoading} />
                            </SectionErrorBoundary>
                        ))}
                    </div>
                </section>

                <section className="p-6 bg-white/[0.02] border border-border rounded-xl">
                    <h2 className="text-xl font-bold uppercase tracking-tight text-white mb-4">Method</h2>
                    <ul className="space-y-2 text-sm text-muted-foreground leading-relaxed">
                        <li>Stance compares the policy rate with the model rate, with a 50 bp dead band. Model rate is the Taylor rule (balanced approach): i = r* + π + 0.5(π − 2) + 2(u* − u). It is shown for the Fed only. The other banks show Unavailable until their inputs are published here.</li>
                        <li>BoJ policy rate is the realised overnight call-rate average, not the announced target level.</li>
                        <li>China rates and M2 are republished by chinadata.live. India M3 is read from dbie.rbihub.in, a JSON mirror of RBI DBIE. The cards name the source on each line.</li>
                        <li>Related: <TrailLink to="/labs/central-bank-gold-purchases/" className="underline">Central bank gold purchases</TrailLink>, <TrailLink to="/labs/de-dollarization-gold/" className="underline">De-dollarization gold lab</TrailLink>.</li>
                    </ul>
                </section>

                <section className="p-8 bg-white/[0.02] border border-border rounded-xl">
                    <h2 className="text-xl font-bold uppercase tracking-tight text-white mb-6">Frequently Asked Questions</h2>
                    <div className="space-y-6">
                        {faqItems.map(({ question, answer }) => (
                            <div key={question} className="space-y-1">
                                <h3 className="text-sm font-bold text-amber-400">{question}</h3>
                                <p className="text-sm text-muted-foreground leading-relaxed">{answer}</p>
                            </div>
                        ))}
                    </div>
                </section>
                <RelatedContent />
                <RelatedMetrics />
            </div>
        </>
    );
};
