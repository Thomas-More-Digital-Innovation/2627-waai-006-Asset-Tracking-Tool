from datetime import date, datetime
from io import BytesIO

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from openpyxl import Workbook
from openpyxl.styles import Font
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet
from sqlalchemy import extract, func, select

from ..availability import broken_per_item
from ..dependencies import DbSession, get_admin_user
from ..models import Category, Item, Reservation, ReservationItem

router = APIRouter(prefix="/export", tags=["export"], dependencies=[Depends(get_admin_user)])

XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


def fill_sheet(sheet: Worksheet, headers: list[str], rows: list[list]) -> None:
    """Writes a table with a bold header that stays in view, filters on every column and fitting widths."""
    sheet.append(headers)
    for cell in sheet[1]:
        cell.font = Font(bold=True)
    for row in rows:
        sheet.append(row)
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions
    for index, header in enumerate(headers, start=1):
        longest = max([len(str(row[index - 1] or "")) for row in rows] + [len(header)])
        sheet.column_dimensions[get_column_letter(index)].width = min(longest + 2, 60)


@router.get("")
def download_export(db: DbSession, year: int, category_id: int | None = None):
    """An Excel file with the items, of one category or all, and how often each was lent out in the given year."""
    category = None
    if category_id is not None:
        category = db.get(Category, category_id)
        if category is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Categorie niet gevonden")

    item_query = select(Item).join(Item.category).order_by(Category.name, Item.name)
    if category is not None:
        item_query = item_query.where(Item.category_id == category.category_id)
    items = db.scalars(item_query).all()

    # A reservation counts as a loan in the year it starts, once it has started: future bookings are not lent out yet
    start = Reservation.start_date + Reservation.start_time
    loans = {
        item_id: (times, pieces)
        for item_id, times, pieces in db.execute(
            select(
                ReservationItem.item_id,
                func.count(func.distinct(ReservationItem.reservation_id)),
                func.sum(ReservationItem.count),
            )
            .join(ReservationItem.reservation)
            .where(extract("year", Reservation.start_date) == year, start <= datetime.now())
            .group_by(ReservationItem.item_id)
        ).all()
    }
    broken = broken_per_item(db)

    workbook = Workbook()
    materials = workbook.active
    materials.title = "Materiaal"
    fill_sheet(
        materials,
        ["Categorie", "Artikelnummer", "Naam", "Omschrijving", "Voorraad", "Open problemen"],
        [
            [item.category.name, item.article_number, item.name, item.detail, item.count, broken.get(item.item_id, 0)]
            for item in items
            if item.is_active
        ],
    )

    # Removed items stay in the figures when they were still lent out that year
    fill_sheet(
        workbook.create_sheet(f"Uitleningen {year}"),
        ["Categorie", "Artikelnummer", "Naam", "Keer uitgeleend", "Stuks uitgeleend", "Verwijderd"],
        [
            [
                item.category.name,
                item.article_number,
                item.name,
                loans.get(item.item_id, (0, 0))[0],
                loans.get(item.item_id, (0, 0))[1],
                "" if item.is_active else "ja",
            ]
            for item in items
            if item.is_active or item.item_id in loans
        ],
    )

    output = BytesIO()
    workbook.save(output)
    name = f"export-{category.name if category else 'alle-categorieen'}-{year}-{date.today()}.xlsx"
    # Only safe characters in the file name, so every browser keeps it as it is
    safe_name = "".join(char if (char.isascii() and char.isalnum()) or char in "-_." else "-" for char in name)
    return Response(
        output.getvalue(),
        media_type=XLSX_TYPE,
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
    )
