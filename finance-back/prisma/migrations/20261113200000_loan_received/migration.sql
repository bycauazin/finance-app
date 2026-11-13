-- Money received from a loan (or an FGTS advance): cash that came in, but not
-- income — it stays out of the "salary − bills" result and out of extras.
ALTER TYPE "MonthItemKind" ADD VALUE 'LOAN_RECEIVED';
