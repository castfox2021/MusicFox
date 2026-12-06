import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const connectionString =
  process.env.DATABASE_URL ??
  'postgresql://musicfox:musicfox_dev_password@localhost:5432/musicfox';

export const pool = new Pool({
  connectionString,
});
