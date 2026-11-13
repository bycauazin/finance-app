import { config } from "dotenv";

// Runs before each test file's imports: point the app at the test database.
config({ quiet: true });
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ORIGIN = "http://localhost:5173";
