import pg from 'pg';

// PostgreSQL DATE has no time or zone. node-postgres would turn it into a JS Date
// at local midnight, and serializing that to JSON can land on the previous day in
// zones east of UTC (such as Asia/Kolkata). Keep it as the 'YYYY-MM-DD' string.
const DATE_OID = 1082;

export function configurePgTypeParsers(): void {
  pg.types.setTypeParser(DATE_OID, (value) => value);
}
