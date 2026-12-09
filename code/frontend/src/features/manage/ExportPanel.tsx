import { Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import Button from '../../components/ui/Button.tsx'
import Dropdown, { type DropdownOption } from '../../components/ui/Dropdown.tsx'
import FormMessage from '../../components/ui/FormMessage.tsx'
import { fetchCategoryOptions } from './api.ts'

// The figures go back a few years, the current year comes first
const currentYear = new Date().getFullYear()
const yearOptions = Array.from({ length: 6 }, (_, index) => {
  const year = String(currentYear - index)
  return { value: year, label: year }
})

function ExportPanel() {
  const [categories, setCategories] = useState<DropdownOption[]>([])
  const [categoryId, setCategoryId] = useState('')
  const [year, setYear] = useState(String(currentYear))
  const [error, setError] = useState('')

  // Loads the categories once, when the panel first appears
  useEffect(() => {
    fetchCategoryOptions()
      .then(setCategories)
      .catch(() => setError('De categorieën konden niet geladen worden.'))
  }, [])

  // The browser downloads the file itself, so it is saved under the name the backend gives it
  function download() {
    const query = new URLSearchParams(categoryId ? { year, category_id: categoryId } : { year })
    window.location.href = `/api/export?${query}`
  }

  return (
    <section className="flex flex-col gap-5 rounded-xl bg-white p-6 shadow">
      <div className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Exporteren naar Excel</h2>
        <p className="text-gray-600">
          Het Excel-bestand heeft twee bladen: <strong>Materiaal</strong> met alle artikels van de gekozen categorie, en{' '}
          <strong>Uitleningen</strong> met per artikel hoeveel keer het uitgeleend is in het gekozen jaar.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Dropdown
          label="Categorie"
          options={[{ value: '', label: 'Alle categorieën' }, ...categories]}
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
        />
        <Dropdown
          label="Jaar voor de uitleningen"
          options={yearOptions}
          value={year}
          onChange={(event) => setYear(event.target.value)}
        />
      </div>

      {error && <FormMessage message={{ text: error, isError: true }} />}

      <Button className="sm:self-start" onClick={download}>
        <Download className="size-4" aria-hidden="true" />
        Excel downloaden
      </Button>
    </section>
  )
}

export default ExportPanel
