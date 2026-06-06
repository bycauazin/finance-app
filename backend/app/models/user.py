from sqlalchemy import Column, Integer, String, DateTime
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database.connection import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, index=True, nullable=False)
    password = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    incomes = relationship("Income", back_populates="user")
    expenses = relationship("Expense", back_populates="user")
    cards = relationship("Card", back_populates="user")
    categories = relationship("Category", back_populates="user")
    financial_goals = relationship("FinancialGoal", back_populates="user")
    monthly_closings = relationship("MonthlyClosing", back_populates="user")