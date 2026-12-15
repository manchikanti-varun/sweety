import 'dotenv/config';
import app from './app.js';

const port = Number(process.env.PORT) || 5001;

app.listen(port, () => {
  console.log(`Sweety API listening on http://localhost:${port}`);
});
