import { useMemo } from 'react'
import { Check } from 'lucide-react'
import { useTargets } from '../hooks/useTargets'
import {
  estimateBurn, isTooLow, kcalFor, LEAST_KCAL, NEEDED, PACES, paceOf, recentDays, tally, targetsFor, type Burn,
} from '../lib/burn'
import { useLogDate } from '../lib/dateContext'
import { clearTargets, setTargets } from '../lib/nutrition'
import { useToast } from '../lib/toast'
import { Card, Divider, Meter, SectionLabel } from './ui'

/** A change in weight in words: "lose 0.2 kg a week". */
function words(pace: number, [lose, keep, gain] = ['lose', 'keep', 'gain']): string {
  return pace === 0 ? `${keep} your weight` : `${pace < 0 ? lose : gain} ${Math.abs(pace)} kg a week`
}
const tenth = (kg: number) => Math.round(kg * 10) / 10

const note = 'font-sans text-[12.5px] text-text-dim leading-[18px]'

/** What you burn by your own log, and what to eat for the weight you want. */
export function BurnSection() {
  const { today } = useLogDate()
  const days = useMemo(() => recentDays(today), [today])
  const burn = useMemo(() => estimateBurn(days), [days])
  const { weighIns, fullDays } = tally(days.slice(-NEEDED.days - 1))

  const title = burn === null ? 'Not enough to go by yet.' : isTooLow(burn) ? 'Some food is missing.' : `About ${burn.kcal} kcal a day.`

  return (
    <div>
      <SectionLabel>What you burn</SectionLabel>
      <Card noPad>
        <div className="p-4 flex flex-col gap-3">
          <p className="font-serif text-[22px] text-text font-medium tracking-[-0.03em]">{title}</p>
          {burn === null ? (
            <>
              <p className={note}>
                Weigh yourself at least three mornings a week, and log all you eat on most days. After four to six
                weeks this shows what you burn in a day, and what to eat to lose, keep or gain weight.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Meter label="Weigh-ins" value={weighIns} target={NEEDED.weighIns} />
                <Meter label="Full food days" value={fullDays} target={NEEDED.fullDays} />
              </div>
              <p className="font-sans text-[11px] text-text-faint leading-[15px]">In the last four weeks.</p>
            </>
          ) : isTooLow(burn) ? (
            <p className={note}>
              Your log says you burn {burn.kcal} kcal a day. A body of {Math.round(burn.weight)} kg needs more than that
              lying still, so some of what you eat isn't in it. Oil, drinks and snacks are easy to miss.
            </p>
          ) : (
            <p className={note}>
              Likely between {burn.low} and {burn.high}. Over the last {Math.round(burn.days / 7)} weeks you ate about {burn.eaten} a
              day and {words(tenth(burn.gained), ['lost', 'kept', 'gained'])}.
            </p>
          )}
        </div>
        {burn && !isTooLow(burn) && <Paces burn={burn} />}
      </Card>
    </div>
  )
}

function Paces({ burn }: { burn: Burn }) {
  const now = useTargets()
  const toast = useToast()

  const use = (kcal: number) => {
    const next = targetsFor(kcal, burn.weight, now)
    setTargets(next)
    toast({
      message: `Target set to ${kcal} kcal and ${next.protein} g of protein`,
      actionLabel: 'Undo',
      onAction: () => (now ? setTargets(now) : clearTargets()),
    })
  }

  return (
    <>
      {PACES.map(pace => {
        const kcal = kcalFor(burn, pace)
        const chosen = now?.kcal === kcal
        return (
          <div key={pace}>
            <Divider />
            <button
              onClick={() => use(kcal)}
              disabled={chosen || kcal < LEAST_KCAL}
              className="w-full flex items-center gap-3 px-4 py-3 text-left bg-transparent border-none cursor-pointer transition-colors enabled:hover:bg-panel-inset/50 disabled:cursor-default"
            >
              <span className="flex-1 font-sans text-[13.5px] text-text font-medium first-letter:uppercase">{words(pace)}</span>
              {kcal < LEAST_KCAL ? (
                <span className="font-sans text-[12px] text-text-faint text-right">Under {LEAST_KCAL} kcal. Ask a doctor.</span>
              ) : (
                <>
                  <span className="font-mono text-[12px] text-text-dim">{kcal} kcal</span>
                  <span className="w-[42px] font-mono text-[11px] text-accent uppercase tracking-[0.06em] text-right">
                    {chosen ? <Check size={14} strokeWidth={2.2} className="inline" aria-label="Your target" /> : 'Use'}
                  </span>
                </>
              )}
            </button>
          </div>
        )
      })}
      <Divider />
      <div className="px-4 py-3 flex flex-col gap-2">
        {now && !PACES.some(pace => kcalFor(burn, pace) === now.kcal) && (
          <p className={note}>At your target of {now.kcal} kcal you'd {words(tenth(paceOf(burn, now.kcal)))}.</p>
        )}
        <p className="font-sans text-[11px] text-text-faint leading-[15px]">
          It only knows what you log, so food you leave out makes it too low. In the first weeks of a diet it's too
          high, because the first weight to go is mostly water.
        </p>
      </div>
    </>
  )
}
