import express from "express"
import { authenticate } from "../middleware/authenticate.js"
import { topUpWallet, withdrawWallet } from "../controllers/walletController.js"

const router = express.Router()

router.post("/topup", authenticate, topUpWallet)
router.post("/withdraw", authenticate, withdrawWallet)

export default router
