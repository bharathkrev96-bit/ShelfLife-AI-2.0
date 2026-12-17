import { motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Flame,
  HeartHandshake,
  Leaf,
  MapPinned,
  ScanLine,
  Scale,
  ShieldCheck,
  Sparkles,
  Sprout,
  Store,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { Logo } from '../components/Logo';
import { api } from '../lib/api';
import { formatNumber } from '../lib/format';
import type { PublicStats } from '../lib/types';

const fadeUp = {
  initial: { opacity: 0, y: 22 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-70px' },
  transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] as const },
};

function HeroLoop() {
  const orbitChips = [
    { label: 'Risk score', value: '44 · Medium', icon: ScanLine, className: 'left-0 top-[12%] sm:-left-4', delay: 0 },
    { label: 'AI pathway', value: 'Donation', icon: HeartHandshake, className: 'right-0 top-[24%] sm:-right-4', delay: 0.5 },
    { label: 'Top match', value: '97% · 4.5 km', icon: MapPinned, className: 'bottom-[17%] right-0 sm:-right-2', delay: 1 },
    { label: 'Approval gate', value: 'Human required', icon: ShieldCheck, className: 'bottom-[7%] left-0 sm:-left-4', delay: 1.5 },
  ];
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[520px]">
      <div className="absolute inset-[8%] rounded-full bg-[radial-gradient(circle_at_35%_30%,rgba(183,227,107,0.28),rgba(27,92,70,0.12)_45%,transparent_70%)] blur-2xl" />
      <motion.div className="absolute inset-[7%] rounded-full border border-dashed border-lime-300/25" animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 80, ease: 'linear' }} />
      <motion.div className="absolute inset-[19%] rounded-full border border-white/10" animate={{ rotate: -360 }} transition={{ repeat: Infinity, duration: 110, ease: 'linear' }}>
        <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-lime-300 shadow-[0_0_18px_rgba(183,227,107,0.9)]" />
        <span className="absolute -bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-emerald-300/80" />
      </motion.div>

      <motion.div
        className="glass-dark absolute left-1/2 top-1/2 w-[64%] -translate-x-1/2 -translate-y-1/2 rounded-[28px] p-5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.8)] sm:p-6"
        initial={{ opacity: 0, scale: 0.92 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.25, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-lime-300/80">Live decision</p>
            <p className="mt-1 font-display text-lg font-extrabold text-white">Fresh Tomatoes</p>
            <p className="text-[11px] text-forest-100/55">45 kg · SL-B-0001</p>
          </div>
          <div className="relative h-[72px] w-[72px] shrink-0">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              <circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
              <motion.circle
                cx="50" cy="50" r="40" fill="none" stroke="#f59e0b" strokeWidth="8" strokeLinecap="round"
                strokeDasharray={251.3}
                initial={{ strokeDashoffset: 251.3 }}
                animate={{ strokeDashoffset: 251.3 * (1 - 0.44) }}
                transition={{ delay: 0.8, duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-lg font-extrabold leading-none text-white">44</span>
              <span className="text-[8px] font-semibold uppercase tracking-wider text-forest-100/60">Medium</span>
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-lime-300/20 bg-lime-400/10 px-3 py-2">
          <HeartHandshake className="h-4 w-4 shrink-0 text-lime-300" />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-lime-200/70">Recommended pathway</p>
            <p className="text-xs font-bold text-white">Donation · eligible</p>
          </div>
          <span className="rounded-full bg-lime-400 px-2 py-0.5 text-[9px] font-extrabold text-forest-950">PENDING</span>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
          {[
            { icon: Sprout, label: 'Compost' },
            { icon: Flame, label: 'Biogas' },
            { icon: ShieldCheck, label: 'Review' },
          ].map((item) => (
            <div key={item.label} className="rounded-lg border border-white/10 bg-white/[0.04] px-1 py-1.5">
              <item.icon className="mx-auto h-3 w-3 text-forest-100/60" />
              <p className="mt-0.5 text-[9px] font-medium text-forest-100/60">{item.label}</p>
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-1.5 text-[10px] text-forest-100/55">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> 4 recipients matched · awaiting admin
        </div>
      </motion.div>

      {orbitChips.map((chip) => (
        <motion.div
          key={chip.label}
          className={`glass-dark absolute z-10 flex items-center gap-2.5 rounded-2xl px-3 py-2.5 shadow-lift ${chip.className}`}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: [0, -7, 0] }}
          transition={{ opacity: { delay: 0.55 + chip.delay * 0.12, duration: 0.5 }, y: { repeat: Infinity, duration: 5.5 + chip.delay, ease: 'easeInOut', delay: chip.delay * 0.4 } }}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-lime-400/15 text-lime-300">
            <chip.icon className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-forest-100/50">{chip.label}</p>
            <p className="whitespace-nowrap text-xs font-bold text-white">{chip.value}</p>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

export default function LandingPage() {
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [statsError, setStatsError] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get<PublicStats>('/public/stats', { auth: false })
      .then((data) => {
        if (active) setStats(data);
      })
      .catch(() => {
        if (active) setStatsError(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const statCards = [
    { label: 'Food saved', value: stats?.food_saved_kg ?? 0, suffix: 'kg', icon: HeartHandshake, format: (v: number) => formatNumber(v, 0) },
    { label: 'CO₂e avoided', value: stats?.co2_avoided_kg ?? 0, suffix: 'kg', icon: Leaf, format: (v: number) => formatNumber(v, 0) },
    { label: 'Active recipients', value: stats?.active_recipients ?? 0, suffix: '', icon: Users, format: (v: number) => formatNumber(v, 0) },
    { label: 'Batches logged', value: stats?.batches_logged ?? 0, suffix: '', icon: ScanLine, format: (v: number) => formatNumber(v, 0) },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden bg-canvas">
      {/* HERO */}
      <section className="relative overflow-hidden bg-forest-950 text-white">
        <div className="dark-grid pointer-events-none absolute inset-0 opacity-60" />
        <div className="pointer-events-none absolute -left-40 top-10 h-[520px] w-[520px] rounded-full bg-forest-600/25 blur-[110px]" />
        <div className="pointer-events-none absolute -right-32 top-0 h-[480px] w-[480px] rounded-full bg-lime-400/15 blur-[120px]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-forest-950 to-transparent" />

        <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
          <header className="flex items-center justify-between py-5 sm:py-6">
            <Logo theme="light" />
            <nav className="hidden items-center gap-8 text-sm font-medium text-forest-100/70 md:flex">
              <a href="#how" className="transition hover:text-white">How it works</a>
              <a href="#workflow" className="transition hover:text-white">Recovery workflow</a>
              <a href="#benefits" className="transition hover:text-white">Who it helps</a>
              <a href="#impact" className="transition hover:text-white">Impact</a>
            </nav>
            <div className="flex items-center gap-2.5">
              <Link to="/login" className="hidden rounded-xl px-3.5 py-2 text-sm font-semibold text-forest-50/85 transition hover:bg-white/10 hover:text-white sm:inline-flex">
                Sign in
              </Link>
              <Link to="/login" className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-4 py-2.5 text-sm font-bold text-forest-950 shadow-[0_12px_28px_-12px_rgba(183,227,107,0.8)] transition hover:bg-lime-300">
                Open dashboard <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </header>

          <div className="grid gap-10 pb-28 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center lg:gap-6 lg:pb-36 lg:pt-16">
            <motion.div initial="initial" animate="whileInView" variants={{ initial: {}, whileInView: { transition: { staggerChildren: 0.09 } } }}>
              <motion.div variants={fadeUp} className="inline-flex items-center gap-2 rounded-full border border-lime-300/25 bg-lime-400/10 px-3.5 py-1.5 text-xs font-semibold text-lime-200">
                <Sparkles className="h-3.5 w-3.5" /> Intelligent food recovery · Circular resource optimization
              </motion.div>
              <motion.h1 variants={fadeUp} className="mt-5 font-display text-[2.75rem] font-extrabold leading-[0.98] tracking-[-0.045em] sm:text-6xl xl:text-[4.6rem]">
                Every Food
                <br />
                <span className="bg-gradient-to-r from-lime-300 via-lime-200 to-emerald-200 bg-clip-text text-transparent">Has a Future.</span>
              </motion.h1>
              <motion.p variants={fadeUp} className="mt-6 max-w-xl text-base leading-relaxed text-forest-100/72 sm:text-[1.08rem]">
                Transform surplus food into opportunities through intelligent expiry prediction, circular recovery recommendations, and real-time recipient matching.
              </motion.p>
              <motion.div variants={fadeUp} className="mt-8 flex flex-wrap items-center gap-3">
                <Link to="/login" className="btn-lime !px-6 !py-3.5 text-[0.95rem]">
                  Launch the live demo <ArrowRight className="h-4 w-4" />
                </Link>
                <a href="#how" className="btn border border-white/15 bg-white/[0.06] !px-5 !py-3.5 text-white backdrop-blur transition hover:bg-white/[0.12]">
                  See how it works
                </a>
              </motion.div>
              <motion.div variants={fadeUp} className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-forest-100/60">
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-lime-300" /> Demo accounts included</span>
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-lime-300" /> Explainable rules, not a black box</span>
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5 text-lime-300" /> Human approval always required</span>
              </motion.div>
            </motion.div>

            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7, delay: 0.15 }}>
              <HeroLoop />
            </motion.div>
          </div>
        </div>
      </section>

      {/* LIVE STATS */}
      <section className="relative z-10 mx-auto -mt-16 max-w-7xl px-5 sm:px-8">
        <motion.div {...fadeUp} className="grid grid-cols-2 overflow-hidden rounded-3xl border border-line bg-white shadow-lift lg:grid-cols-4">
          {statCards.map((card, index) => (
            <div key={card.label} className={`flex items-center gap-4 p-5 sm:p-6 ${index % 2 === 0 ? 'border-r border-line' : ''} ${index < 2 ? 'border-b border-line lg:border-b-0' : ''} ${index === 2 ? 'lg:border-r' : ''}`}>
              <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-forest-50 text-forest-700 sm:flex">
                <card.icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                {stats ? (
                  <p className="font-display text-2xl font-extrabold tracking-tight text-forest-950 sm:text-[1.8rem]">
                    <AnimatedNumber value={card.value} format={card.format} />
                    {card.suffix && <span className="ml-1 text-sm font-bold text-muted">{card.suffix}</span>}
                  </p>
                ) : (
                  <div className="skeleton h-8 w-24" />
                )}
                <p className="mt-0.5 text-xs font-medium text-muted">{card.label}{stats ? ' · live' : statsError ? ' · unavailable' : ' · loading'}</p>
              </div>
            </div>
          ))}
        </motion.div>
        {statsError && (
          <p className="mt-3 text-center text-xs text-amber-700">Live statistics are unavailable right now. Start the backend API on port 8000 to load real platform data.</p>
        )}
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="mx-auto max-w-7xl scroll-mt-8 px-5 py-20 sm:px-8 sm:py-28">
        <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
          <p className="eyebrow text-forest-600">The ShelfLife promise</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.035em] text-forest-950 sm:text-[2.6rem]">
            Predict expiry. Decide recovery.<br className="hidden sm:block" /> Connect recipients. Measure impact.
          </h2>
          <p className="mt-4 text-[0.98rem] leading-relaxed text-muted">
            Four connected engines turn a recorded surplus batch into a measured recovery outcome, with a person in control at every safety-sensitive step.
          </p>
        </motion.div>

        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { step: '01', icon: ScanLine, title: 'Predict expiry', text: 'A transparent 0–100 risk score from expiry proximity, shelf-life ratio, storage temperature, condition and storage requirements. Every point is explained.' },
            { step: '02', icon: Scale, title: 'Decide recovery', text: 'The Circular AI engine blocks unsafe donations and recommends donation, compost, biogas, animal feed or human review — with reasons and alternatives.' },
            { step: '03', icon: MapPinned, title: 'Connect recipients', text: 'Eligible food banks, NGOs, community kitchens and recovery facilities are ranked by category fit, distance, capacity, cold storage and operating status.' },
            { step: '04', icon: BarChart3, title: 'Measure impact', text: 'Approved recoveries become impact records. Food saved, waste prevented and estimated CO₂e avoided update automatically in live analytics.' },
          ].map((item, index) => (
            <motion.article
              key={item.step}
              {...fadeUp}
              transition={{ ...fadeUp.transition, delay: index * 0.07 }}
              className="group relative overflow-hidden rounded-3xl border border-line bg-white p-6 shadow-soft transition duration-300 hover:-translate-y-1 hover:border-forest-200 hover:shadow-lift"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-forest-900 text-lime-300 transition group-hover:bg-forest-800">
                  <item.icon className="h-5 w-5" />
                </span>
                <span className="font-display text-xs font-extrabold tracking-[0.2em] text-forest-900/20">{item.step}</span>
              </div>
              <h3 className="mt-6 font-display text-lg font-extrabold text-forest-950">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{item.text}</p>
            </motion.article>
          ))}
        </div>
      </section>

      {/* RECOVERY WORKFLOW */}
      <section id="workflow" className="relative scroll-mt-8 overflow-hidden bg-forest-950 py-20 text-white sm:py-28">
        <div className="dark-grid pointer-events-none absolute inset-0 opacity-50" />
        <div className="pointer-events-none absolute -right-20 bottom-0 h-96 w-96 rounded-full bg-lime-400/10 blur-[100px]" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:items-center">
          <div>
            <motion.div {...fadeUp}>
              <p className="eyebrow text-lime-300/80">From surplus to impact</p>
              <h2 className="mt-3 max-w-xl font-display text-3xl font-extrabold tracking-[-0.035em] sm:text-[2.5rem]">
                One clear workflow. Every decision accounted for.
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-forest-100/65 sm:text-base">
                Follow the live hackathon demonstration from intake to impact. The same flow works for an edible surplus batch and for an expired batch that must be blocked from donation.
              </p>
            </motion.div>
            <div className="mt-9 grid gap-3 sm:grid-cols-2">
              {[
                { n: '1', title: 'Record surplus', text: 'Add a batch with quantity, condition, storage and expiry.' },
                { n: '2', title: 'Scan expiry risk', text: 'See the score, level and every contributing factor.' },
                { n: '3', title: 'Run Circular AI', text: 'Get a pathway, eligibility decision and reason.' },
                { n: '4', title: 'Match recipients', text: 'Rank verified recipients and view them on the map.' },
                { n: '5', title: 'Human approval', text: 'An administrator approves, rejects or asks for inspection.' },
                { n: '6', title: 'Measure impact', text: 'Analytics update from the approved recovery record.' },
              ].map((item, index) => (
                <motion.div
                  key={item.n}
                  {...fadeUp}
                  transition={{ ...fadeUp.transition, delay: index * 0.05 }}
                  className="glass-dark flex items-start gap-3 rounded-2xl p-4"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-lime-400 font-display text-xs font-extrabold text-forest-950">{item.n}</span>
                  <div>
                    <p className="font-display text-sm font-bold text-white">{item.title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-forest-100/60">{item.text}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>

          <motion.div {...fadeUp} className="relative">
            <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-xl sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime-400 text-forest-950"><ShieldCheck className="h-4 w-4" /></span>
                  <div>
                    <p className="font-display text-sm font-bold text-white">Responsible AI by design</p>
                    <p className="text-[11px] text-forest-100/55">Safety is a hard gate, not a suggestion</p>
                  </div>
                </div>
                <span className="chip border border-white/10 bg-white/[0.06] text-forest-100/70">Rule-based</span>
              </div>
              <ul className="mt-5 space-y-3 text-sm text-forest-50/85">
                {[
                  'Expired or unsafe batches are blocked from donation at both recommendation and approval time.',
                  'The risk score is a transparent rule assessment, never presented as a food-safety certificate.',
                  'Every recommendation explains its reason, eligibility status and alternative pathways.',
                  'No donation is ever approved or executed automatically. An administrator decides every request.',
                  'Estimated environmental impact is clearly labelled with configurable planning factors.',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lime-300" />
                    <span className="leading-relaxed">{line}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6 rounded-2xl border border-amber-300/20 bg-amber-400/10 p-4">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-200/80">Failure case · expired batch</p>
                <p className="mt-2 text-sm font-semibold text-white">Donation blocked. Compost recommended.</p>
                <p className="mt-1.5 text-xs leading-relaxed text-forest-100/65">
                  “The batch expired 1 day ago. Expired food is blocked from donation. The configured category rules make Compost the preferred alternative recovery pathway. Human approval is required before release.”
                </p>
                <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                  <span className="rounded-full bg-red-400/15 px-2.5 py-1 font-semibold text-red-200">Donation: blocked</span>
                  <span className="rounded-full bg-lime-400/15 px-2.5 py-1 font-semibold text-lime-200">Compost: recommended</span>
                  <span className="rounded-full bg-white/10 px-2.5 py-1 font-semibold text-forest-100/70">Human approval: required</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* BENEFITS */}
      <section id="benefits" className="mx-auto max-w-7xl scroll-mt-8 px-5 py-20 sm:px-8 sm:py-28">
        <motion.div {...fadeUp} className="mx-auto max-w-2xl text-center">
          <p className="eyebrow text-forest-600">Built for both sides of recovery</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.035em] text-forest-950 sm:text-[2.5rem]">Less waste. More meals. Proof of impact.</h2>
        </motion.div>
        <div className="mt-12 grid gap-5 lg:grid-cols-2">
          <motion.article {...fadeUp} className="relative overflow-hidden rounded-3xl bg-forest-900 p-7 text-white shadow-lift sm:p-9">
            <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-lime-400/15 blur-3xl" />
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-lime-400 text-forest-950"><Store className="h-5 w-5" /></span>
            <p className="eyebrow mt-6 text-lime-300/80">For food businesses & retailers</p>
            <h3 className="mt-2 font-display text-2xl font-extrabold tracking-tight">Make the best call before stock becomes waste.</h3>
            <ul className="mt-6 space-y-3.5 text-sm text-forest-50/85">
              {[
                'See which batches need attention first with a ranked risk score and clear reasons.',
                'Know instantly whether a batch can be donated or needs another recovery route.',
                'Find the closest eligible recipient with capacity, cold storage and category fit.',
                'Replace ad-hoc disposal with a documented, audit-ready recovery trail.',
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lime-300" /><span className="leading-relaxed">{line}</span></li>
              ))}
            </ul>
            <Link to="/login" className="btn-lime mt-8">Add your surplus <ArrowRight className="h-4 w-4" /></Link>
          </motion.article>

          <motion.article {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.08 }} className="relative overflow-hidden rounded-3xl border border-line bg-white p-7 shadow-soft sm:p-9">
            <div className="light-grid pointer-events-none absolute inset-0 opacity-60" />
            <div className="relative">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-forest-100 text-forest-800"><Users className="h-5 w-5" /></span>
              <p className="eyebrow mt-6 text-forest-600">For NGOs, food banks & facilities</p>
              <h3 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-forest-950">Receive the right food, with the context you need.</h3>
              <ul className="mt-6 space-y-3.5 text-sm text-ink/75">
                {[
                  'See matched donations with distance, quantity fit, storage compatibility and match score.',
                  'Know that expired, spoiled or poorly stored food never reaches your donation queue.',
                  'Coordinate with community kitchens, composters, biogas plants and approved feed operators.',
                  'Track diverted kilograms and estimated CO₂e avoided for your own impact reporting.',
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-forest-600" /><span className="leading-relaxed">{line}</span></li>
                ))}
              </ul>
              <Link to="/login" className="btn-primary mt-8">Explore the network <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </motion.article>
        </div>
      </section>

      {/* IMPACT */}
      <section id="impact" className="mx-auto max-w-7xl scroll-mt-8 px-5 pb-20 sm:px-8 sm:pb-28">
        <motion.div {...fadeUp} className="relative overflow-hidden rounded-[2rem] border border-forest-200/70 bg-gradient-to-br from-forest-50 via-white to-lime-50 p-7 sm:p-10 lg:p-12">
          <div className="light-grid pointer-events-none absolute inset-0 opacity-50" />
          <div className="relative grid gap-10 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:items-center">
            <div>
              <p className="eyebrow text-forest-600">Measured, not guessed</p>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.035em] text-forest-950 sm:text-[2.5rem]">Every recovered kilogram tells a story.</h2>
              <p className="mt-4 text-sm leading-relaxed text-muted sm:text-base">
                Completed recoveries update the impact ledger automatically. Donation, animal feed, compost and biogas each use a clearly labelled planning factor for estimated CO₂e avoided.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/login" className="btn-primary !px-5 !py-3">Open the live dashboard <ArrowRight className="h-4 w-4" /></Link>
                <a href="#workflow" className="btn-secondary !px-5 !py-3">Review the workflow</a>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { label: 'Food diverted from waste', value: stats?.food_diverted_kg ?? 0, suffix: 'kg', icon: Sprout },
                { label: 'Food saved for people & feed', value: stats?.food_saved_kg ?? 0, suffix: 'kg', icon: HeartHandshake },
                { label: 'Estimated CO₂e avoided', value: stats?.co2_avoided_kg ?? 0, suffix: 'kg', icon: Leaf },
                { label: 'Recovery rate', value: stats?.recovery_rate_percent ?? 0, suffix: '%', icon: BarChart3 },
              ].map((item) => (
                <div key={item.label} className="rounded-2xl border border-forest-100 bg-white/85 p-5 shadow-soft backdrop-blur">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-forest-50 text-forest-700"><item.icon className="h-4 w-4" /></span>
                  <p className="mt-4 font-display text-2xl font-extrabold tracking-tight text-forest-950 sm:text-[1.9rem]">
                    {stats ? <><AnimatedNumber value={item.value} format={(v) => formatNumber(v, 1)} /><span className="ml-1 text-sm font-bold text-muted">{item.suffix}</span></> : <span className="inline-block h-8 w-24 animate-pulse rounded-lg bg-forest-900/10" />}
                  </p>
                  <p className="mt-1 text-xs font-medium text-muted">{item.label}</p>
                </div>
              ))}
            </div>
          </div>
          <p className="relative mt-7 border-t border-forest-100 pt-4 text-[11px] leading-relaxed text-muted">
            {stats?.disclaimer ?? 'Environmental values are planning estimates from configurable emission factors. They are not independently verified measurements or audited carbon credits.'}
          </p>
        </motion.div>
      </section>

      {/* FINAL CTA + FOOTER */}
      <footer className="bg-forest-950 text-white">
        <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-20">
          <motion.div {...fadeUp} className="flex flex-col items-start justify-between gap-6 rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.08] to-white/[0.03] p-7 sm:p-10 lg:flex-row lg:items-center">
            <div>
              <p className="eyebrow text-lime-300/80">ShelfLife AI 2.0</p>
              <h2 className="mt-2 max-w-2xl font-display text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl">Ready to see every food get a future?</h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-forest-100/65">Open the live demo with a clearly labelled demo account and run the full eight-step judge scenario.</p>
            </div>
            <Link to="/login" className="btn-lime shrink-0 !px-6 !py-3.5 text-[0.95rem]">Launch ShelfLife AI <ArrowRight className="h-4 w-4" /></Link>
          </motion.div>
          <div className="mt-10 flex flex-col items-start justify-between gap-5 border-t border-white/10 pt-8 sm:flex-row sm:items-center">
            <div>
              <Logo theme="light" />
              <p className="mt-3 text-xs text-forest-100/50">Intelligent Food Recovery & Circular Resource Optimization Platform.</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-forest-100/55">
              <Link to="/login" className="transition hover:text-white">Sign in</Link>
              <Link to="/register" className="transition hover:text-white">Create account</Link>
              <a href="#how" className="transition hover:text-white">How it works</a>
              <span>Bengaluru pilot network · {new Date().getFullYear()}</span>
            </div>
          </div>
          <p className="mt-6 max-w-4xl text-[11px] leading-relaxed text-forest-100/35">
            ShelfLife AI 2.0 provides decision support. Risk scores and recovery recommendations are rule-based assessments, not food-safety certificates. All donations and recovery actions require human approval. Impact figures are estimates from configurable factors.
          </p>
        </div>
      </footer>
    </div>
  );
}
