import express from 'express'
import cors from 'cors'
import morgan from 'morgan'
import prisma from './lib/prisma.js'
import orderRoutes from "./routes/order.routes.js"
import productRoutes from './routes/product.routes.js'
import adminRoutes from './routes/admin.routes.js'
import authRoutes from "./routes/auth.routes.js"
import categoryRoutes from './routes/category.routes.js';
import addressRoutes from './routes/address.routes.js';
import walletRoutes from "./routes/wallet.routes.js"
import bidRoutes from "./routes/bid.routes.js"
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use('/uploads', express.static(path.join(__dirname, '../uploads')))
// 🔥 Fix BigInt JSON serialization
BigInt.prototype.toJSON = function () {
  return this.toString()
}
app.use(cors())
app.use(express.json())
app.use(morgan('dev'))
app.use("/api/orders", orderRoutes)
app.use('/api/products', productRoutes)
app.use('/api/admin', adminRoutes)
app.use('/api/auth', authRoutes)
app.use('/api/categories', categoryRoutes);
app.use('/api/addresses', addressRoutes);
app.use("/api/wallet", walletRoutes)
app.use("/api/bids", bidRoutes)


app.get('/', (req, res) => {
  res.json({ message: 'Auction API Running' })
})

app.get('/test-db', async (req, res) => { 
  try {
    await prisma.$queryRaw`SELECT 1`
    res.json({ status: 'Database Connected ✅' })
  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Database Connection Failed ❌' })
  }
})

// Global Error Handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error'
  });
});

export default app