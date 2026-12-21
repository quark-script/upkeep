import { Clock, Dumbbell, Flame, Trophy } from 'lucide-react'
import { useLocalStorage } from '../hooks/useLocalStorage'
import { KEYS } from '../lib/storage'
import {
  exerciseName, formatSet, logUnit, prEvents, sessionMinutes, sessionVolume, topSet,
} from '../lib/stats'
import { count } from '../lib/text'
import type { Session } from '../lib/types'
import { Btn, Card, Divider, SectionLabel } from './ui'

/** What you see after finishing a workout. */
export function WorkoutSummary({ session, onDone }: { session: Session; onDone: () => void }) {
  const [sessions] = useLocalStorage<Session[]>(KEYS.SESSIONS, [])
  const records = prEvents(sessions).filter(e => e.session.id === session.id)
  const minutes = sessionMinutes(session)
  const sets = session.exercises.flatMap(e => e.sets)

  const stats = [
    { icon: Clock,    value: minutes || '–', unit: 'MIN' },
    { icon: Dumbbell, value: Math.round(sessionVolume(session)).toLocaleString(), unit: 'KG' },
    { icon: Trophy,   value: `${sets.filter(s => s.done).length}/${sets.length}`, unit: 'SETS' },
  ]
  const Hero = records.length > 0 ? Trophy : Flame

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-vault overflow-y-auto">
      <div className="max-w-[720px] mx-auto w-full px-4 md:px-8 pt-12 pb-10 flex flex-col gap-6 min-h-full">
        <div className="flex flex-col items-center text-center pt-4">
          <div className="w-16 h-16 rounded-[18px] bg-accent flex items-center justify-center mb-5 shadow-card">
            <Hero size={28} strokeWidth={1.5} className="text-accent-text" />
          </div>
          <p className="font-mono text-[11px] text-text-dim uppercase tracking-[0.14em] mb-2">
            {minutes ? 'Session complete' : 'Entry saved'}
          </p>
          <h1 className="font-serif text-[36px] leading-[40px] font-medium text-text tracking-[-0.05em]">
            {records.length === 0 ? 'Work done.' : records.length === 1 ? 'New PR hit.' : 'New PRs hit.'}
          </h1>
          {records.length > 0 && (
            <p className="font-sans text-[14px] text-text-dim mt-2 leading-[20px]">
              {records.map(e => exerciseName(e.log)).join(' · ')}
            </p>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {stats.map(({ icon: Icon, value, unit }) => (
            <Card key={unit} className="flex flex-col items-center py-4 gap-1">
              <Icon size={14} strokeWidth={1.6} className="text-text-faint mb-1" />
              <span className="font-mono text-[22px] font-medium text-text tracking-[-0.03em]">{value}</span>
              <span className="font-mono text-[10px] text-text-dim uppercase tracking-[0.06em]">{unit}</span>
            </Card>
          ))}
        </div>

        <div>
          <SectionLabel>Exercises</SectionLabel>
          <Card noPad>
            {session.exercises.filter(e => topSet(e)).map((e, i) => (
              <div key={e.exerciseId}>
                {i > 0 && <Divider />}
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="font-serif text-[15px] text-text font-medium">{exerciseName(e)}</span>
                  <span className="font-mono text-[12px] text-text-dim tracking-[0.02em] shrink-0">
                    {count(e.sets.filter(s => s.done).length, 'set')} · {formatSet(topSet(e)!, logUnit(e))}
                  </span>
                </div>
              </div>
            ))}
          </Card>
        </div>

        <Btn fullWidth onClick={onDone} className="mt-auto">Back to today</Btn>
      </div>
    </div>
  )
}
