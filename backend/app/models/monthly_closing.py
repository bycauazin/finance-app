from sqlalchemy import Column, Integer, String, Numeric, DateTime, JSON, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database.connection import Base

class MonthlyClosing(Base):
    __tablename__ = "monthly_closings"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    month = Column(Integer, nullable=False)
    year = Column(Integer, nullable=False)
    total_income = Column(Numeric(10, 2), default=0)
    total_expense = Column(Numeric(10, 2), default=0)
    score = Column(Integer, default=0)
    score_feedback = Column(String(500), nullable=True)
    snapshot = Column(JSON, nullable=True)
    closed_at = Column(DateTime(timezone=True), server_default=func.now())

    user = relationship("User", back_populates="monthly_closings")