import { ArrowLeft, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import Button from '../../components/ui/Button.tsx'
import Dropdown from '../../components/ui/Dropdown.tsx'
import FormMessage from '../../components/ui/FormMessage.tsx'
import QuantityStepper from '../../components/ui/QuantityStepper.tsx'
import {
  createReservation,
  fetchDepartments,
  updateReservation,
  type AvailableItem,
  type Department,
  type Period,
} from './api.ts'
import { loadEditedDepartment, type Cart } from './cart.ts'

type CartViewProps = {
  period: Period
  items: AvailableItem[]
  cart: Cart
  // The reservation that is being changed; without one a new reservation is placed
  reservationId: number | null
  onChange: (itemId: number, count: number) => void
  onReserved: () => void
  backHref: string
}

function CartView({ period, items, cart, reservationId, onChange, onReserved, backHref }: CartViewProps) {
  const [departments, setDepartments] = useState<Department[]>([])
  // A reservation that is being changed starts with the department it was placed for
  const [departmentId, setDepartmentId] = useState(() => {
    const editedDepartment = reservationId ? loadEditedDepartment(reservationId) : null
    return editedDepartment ? String(editedDepartment) : ''
  })
  const [error, setError] = useState('')
  const [isDone, setIsDone] = useState(false)

  // Loads the departments once, when the cart first appears
  useEffect(() => {
    fetchDepartments()
      .then(setDepartments)
      .catch(() => setError('De afdelingen konden niet geladen worden.'))
  }, [])

  const lines = items.filter((item) => cart[item.item_id] > 0)
  // Lines that ask for more than is free now, those have to be changed before saving
  const hasTooMany = lines.some((item) => cart[item.item_id] > item.available)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Prevents the browser from reloading the page when the form is submitted
    event.preventDefault()
    const reservationLines = lines.map((item) => ({ item_id: item.item_id, count: cart[item.item_id] }))
    try {
      if (reservationId) {
        await updateReservation(reservationId, period, Number(departmentId), reservationLines)
      } else {
        await createReservation(period, Number(departmentId), reservationLines)
      }
      onReserved()
      setIsDone(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Er ging iets mis.')
    }
  }

  if (isDone) {
    return (
      <section className="flex w-full max-w-2xl flex-col gap-3 rounded-xl bg-white p-6 shadow">
        <h2 className="text-lg font-semibold">
          {reservationId ? 'Je reservering is gewijzigd' : 'Je reservering is geplaatst'}
        </h2>
        <Link className="self-start text-primary hover:underline" to={reservationId ? '/reservations' : '/reserve'}>
          {reservationId ? 'Terug naar reserveringen' : 'Nieuwe reservering maken'}
        </Link>
      </section>
    )
  }

  return (
    <section className="flex w-full max-w-2xl flex-col gap-4">
      <Link className="flex items-center gap-2 self-start text-sm font-medium text-primary hover:underline" to={backHref}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        Verder kiezen
      </Link>

      <form className="flex flex-col gap-5 rounded-xl bg-white p-6 shadow" onSubmit={handleSubmit}>
        <h2 className="text-lg font-semibold">Winkelmandje</h2>

        {lines.length === 0 ? (
          <p className="text-gray-600">Je mandje is leeg.</p>
        ) : (
          <>
            <ul className="divide-y divide-gray-200 border-y border-gray-200">
              {lines.map((item) => (
                <li className="flex flex-wrap items-center gap-3 py-3" key={item.item_id}>
                  <div className="min-w-32 flex-1">
                    <p className="font-medium break-words">{item.name}</p>
                    {cart[item.item_id] > item.available && (
                      <p className="text-sm font-medium text-red-700">
                        {item.available > 0
                          ? `Nog maximaal ${item.available} mogelijk op dit moment`
                          : 'Niet meer beschikbaar op dit moment'}
                      </p>
                    )}
                  </div>
                  <div className="ml-auto flex items-center gap-1">
                    <QuantityStepper
                      value={cart[item.item_id]}
                      max={item.available}
                      onChange={(count) => onChange(item.item_id, count)}
                    />
                    <button
                      className="flex size-10 cursor-pointer items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-red-700"
                      type="button"
                      aria-label={`${item.name} verwijderen`}
                      onClick={() => onChange(item.item_id, 0)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <Dropdown
              label="Voor welke afdeling reserveer je?"
              options={departments.map((department) => ({
                value: String(department.department_id),
                label: department.name,
              }))}
              placeholder="Kies een afdeling"
              value={departmentId}
              onChange={(event) => setDepartmentId(event.target.value)}
              required
            />

            {hasTooMany && (
              <FormMessage
                message={{
                  text: 'Van sommige items is nu minder beschikbaar. Pas de aantallen aan voordat je opslaat.',
                  isError: true,
                }}
              />
            )}
            {error && <FormMessage message={{ text: error, isError: true }} />}

            {reservationId && (
              <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                Je wijzigingen zijn pas opgeslagen als je op <strong>Wijzigingen opslaan</strong> klikt.
              </p>
            )}

            <Button className="sm:self-start" type="submit" disabled={hasTooMany}>
              {reservationId ? 'Wijzigingen opslaan' : 'Reserveren'}
            </Button>
          </>
        )}
      </form>
    </section>
  )
}

export default CartView
