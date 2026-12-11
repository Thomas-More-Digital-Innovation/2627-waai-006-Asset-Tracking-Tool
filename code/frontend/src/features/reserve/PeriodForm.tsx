import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import Button from '../../components/ui/Button.tsx'
import FormMessage from '../../components/ui/FormMessage.tsx'
import Input from '../../components/ui/Input.tsx'
import { fetchSettings, type ApplicationSettings } from '../settings/api.ts'
import { updateReservation, type Period } from './api.ts'
import { clearCart, loadCart, loadEditedDepartment } from './cart.ts'

// The weekday ids of the backend run from 1 (Monday) to 7 (Sunday)
const dayNames = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag']

// A date as YYYY-MM-DD in the visitor's own time zone
function toDateText(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

// A YYYY-MM-DD date as DD/MM/YYYY
function formatDate(date: string) {
  return date.split('-').reverse().join('/')
}

// The weekday of a date as 1 (Monday) to 7 (Sunday)
function weekdayOf(date: Date) {
  return date.getDay() === 0 ? 7 : date.getDay()
}

// The first date from today that falls on the given weekday; without a weekday that is today
function firstDateOn(weekday?: number | null) {
  const date = new Date()
  if (!weekday) {
    return toDateText(date)
  }
  date.setDate(date.getDate() + ((weekday - weekdayOf(date) + 7) % 7))
  return toDateText(date)
}

type PeriodFormProps = {
  // Fills in the form when the visitor comes back to change the period
  initial?: Period | null
  // The reservation that is being changed, kept in the address so the cart stays the same
  reservationId?: number | null
  // Called once the changed reservation is saved
  onSaved?: () => void
}

function PeriodForm({ initial, reservationId, onSaved }: PeriodFormProps) {
  const navigate = useNavigate()
  const [settings, setSettings] = useState<ApplicationSettings | null>(null)
  const [isLoaded, setIsLoaded] = useState(false)
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [isDone, setIsDone] = useState(false)
  // Kept in state, because with a summer period the chosen dates decide whether the summer rules count
  const [startDate, setStartDate] = useState(initial?.start_date ?? '')
  const [endDate, setEndDate] = useState(initial?.end_date ?? '')

  // Loads the settings once, to know whether the summer rules apply
  useEffect(() => {
    fetchSettings()
      .then(setSettings)
      // Without settings the form still works, the backend checks the rules again when reserving
      .catch(() => setSettings(null))
      .finally(() => setIsLoaded(true))
  }, [])

  if (!isLoaded) {
    return null
  }

  if (isDone) {
    return (
      <section className="flex w-full max-w-2xl flex-col gap-3 rounded-xl bg-white p-6 shadow">
        <h2 className="text-lg font-semibold">Je reservering is gewijzigd</h2>
        <Link className="self-start text-primary hover:underline" to="/reservations">
          Terug naar reserveringen
        </Link>
      </section>
    )
  }

  // The summer rules only count while the summer arrangement is switched on
  const summer = settings?.is_summer_time ? settings : null
  const summerFrom = summer?.summer_from_date
  const summerUntil = summer?.summer_until_date
  const hasSummerPeriod = Boolean(summerFrom || summerUntil)
  // Without a period the rules always count; with one, only for a reservation with a day in it.
  // Until a date is chosen it is not known yet, then the fields stay free.
  const knownStart = startDate || endDate
  const knownEnd = endDate || startDate
  const summerApplies =
    Boolean(summer) &&
    (!hasSummerPeriod ||
      (Boolean(knownStart) && (!summerFrom || knownEnd >= summerFrom) && (!summerUntil || knownStart <= summerUntil)))
  const rules = summerApplies ? summer : null
  const fixedStartTime = rules?.summer_start_time?.slice(0, 5)
  const fixedEndTime = rules?.summer_end_time?.slice(0, 5)
  const startDay = rules?.summer_start_date_of_week
  const endDay = rules?.summer_end_date_of_week

  // Describes the summer period and its rules, so the visitor knows them before choosing dates
  const summerRules = [
    summer?.summer_start_date_of_week && `starten op ${dayNames[summer.summer_start_date_of_week - 1]}`,
    summer?.summer_start_time && `starten om ${summer.summer_start_time.slice(0, 5)}`,
    summer?.summer_end_date_of_week && `eindigen op ${dayNames[summer.summer_end_date_of_week - 1]}`,
    summer?.summer_end_time && `eindigen om ${summer.summer_end_time.slice(0, 5)}`,
  ].filter(Boolean)
  const summerPeriodText = summerFrom
    ? summerUntil
      ? `Van ${formatDate(summerFrom)} tot en met ${formatDate(summerUntil)}`
      : `Vanaf ${formatDate(summerFrom)}`
    : summerUntil && `Tot en met ${formatDate(summerUntil)}`

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Prevents the browser from reloading the page when the form is submitted
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    // A disabled field is not part of the form, so a fixed time is filled in here
    const period: Period = {
      start_date: String(form.get('start_date')),
      start_time: fixedStartTime ?? String(form.get('start_time')),
      end_date: String(form.get('end_date')),
      end_time: fixedEndTime ?? String(form.get('end_time')),
    }

    if (startDay && weekdayOf(new Date(`${period.start_date}T00:00`)) !== startDay) {
      setError(`De startdatum moet een ${dayNames[startDay - 1]} zijn.`)
      return
    }
    if (endDay && weekdayOf(new Date(`${period.end_date}T00:00`)) !== endDay) {
      setError(`De einddatum moet een ${dayNames[endDay - 1]} zijn.`)
      return
    }
    if (`${period.end_date}T${period.end_time}` <= `${period.start_date}T${period.start_time}`) {
      setError('Het einde moet na het begin liggen.')
      return
    }

    // The chosen period goes into the address, so it survives moving between categories
    // While a reservation is changed, the new period is saved straight away with the items and
    // department already in the cart. Without a department the cart is needed to pick one first.
    const departmentId = reservationId ? loadEditedDepartment(reservationId) : null
    if (reservationId && departmentId) {
      const cart = loadCart(period, reservationId)
      const lines = Object.entries(cart)
        .filter(([, count]) => count > 0)
        .map(([itemId, count]) => ({ item_id: Number(itemId), count }))
      setError('')
      setIsSaving(true)
      try {
        await updateReservation(reservationId, period, departmentId, lines)
        clearCart()
        setIsDone(true)
        onSaved?.()
      } catch (caught) {
        setError(
          `${caught instanceof Error ? caught.message : 'Er ging iets mis.'} Pas de periode aan, of ga naar het winkelmandje om de items aan te passen.`,
        )
      } finally {
        setIsSaving(false)
      }
      return
    }

    const query = new URLSearchParams(
      reservationId ? { ...period, reservation: String(reservationId), view: 'cart' } : period,
    )
    navigate(`/reserve?${query}`)
  }

  // With a fixed weekday the calendar starts on the first such day and moves in steps of a week,
  // so the browser only accepts dates on that weekday. With a summer period the rules depend on
  // the dates themselves, so the calendar stays free and the weekday is checked when saving.
  function dateProps(weekday: number | null | undefined) {
    if (hasSummerPeriod) {
      return { min: firstDateOn() }
    }
    return { min: firstDateOn(weekday), step: weekday ? 7 : undefined }
  }

  return (
    <form className="flex w-full max-w-2xl flex-col gap-5 rounded-xl bg-white p-6 shadow" onSubmit={handleSubmit}>
      <h2 className="text-lg font-semibold">Wanneer wil je reserveren?</h2>

      {hasSummerPeriod && summerPeriodText && summerRules.length > 0 && (
        <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
          {summerPeriodText} geldt de zomerregeling: {summerRules.join(', ')}.
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Input
          label={startDay ? `Startdatum (alleen ${dayNames[startDay - 1]})` : 'Startdatum'}
          name="start_date"
          type="date"
          value={startDate}
          onChange={(event) => setStartDate(event.target.value)}
          required
          {...dateProps(startDay)}
        />
        <Input
          // A new field when the time becomes fixed or free again, so the shown value follows
          key={fixedStartTime ? 'fixed-start' : 'free-start'}
          label="Starttijd"
          name="start_time"
          type="time"
          defaultValue={fixedStartTime ?? initial?.start_time}
          disabled={Boolean(fixedStartTime)}
          required
        />
        <Input
          label={endDay ? `Einddatum (alleen ${dayNames[endDay - 1]})` : 'Einddatum'}
          name="end_date"
          type="date"
          value={endDate}
          onChange={(event) => setEndDate(event.target.value)}
          required
          {...dateProps(endDay)}
        />
        <Input
          key={fixedEndTime ? 'fixed-end' : 'free-end'}
          label="Eindtijd"
          name="end_time"
          type="time"
          defaultValue={fixedEndTime ?? initial?.end_time}
          disabled={Boolean(fixedEndTime)}
          required
        />
      </div>

      {error && <FormMessage message={{ text: error, isError: true }} />}

      <Button className="sm:self-start" type="submit" disabled={isSaving}>
        {reservationId ? 'Wijzigingen opslaan' : 'Reserveer items'}
      </Button>
    </form>
  )
}

export default PeriodForm
