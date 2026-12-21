import { useNavigate } from 'react-router-dom'
import { useLogDate } from '../lib/dateContext'
import { KEYS, writeJSON } from '../lib/storage'
import type { DayPart } from '../lib/types'

/** Go to one part of a day: its workout, or that section of its daily log. */
export function useOpenDay() {
  const navigate = useNavigate()
  const { setActiveDate } = useLogDate()

  return (date: string, part: DayPart) => {
    setActiveDate(date)
    // Daily opens on the section it was last on.
    if (part !== 'workout') writeJSON(KEYS.DAILY_SECTION, part)
    navigate(part === 'workout' ? '/workout' : '/daily')
  }
}
