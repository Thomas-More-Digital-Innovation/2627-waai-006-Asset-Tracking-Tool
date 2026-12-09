from sqlalchemy import ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base


class ItemProblem(Base):
    __tablename__ = "item_problems"

    item_problem_id: Mapped[int] = mapped_column(primary_key=True)
    item_id: Mapped[int] = mapped_column(ForeignKey("items.item_id"), nullable=False)
    note: Mapped[str] = mapped_column(Text, nullable=False)
    # The reservation whose return reported the problem; empty for problems from before this was kept
    # or when that reservation was removed later
    reservation_id: Mapped[int | None] = mapped_column(
        ForeignKey("reservations.reservation_id", ondelete="SET NULL"), nullable=True
    )

    item: Mapped["Item"] = relationship(back_populates="problems")
    reservation: Mapped["Reservation | None"] = relationship(passive_deletes=True)
