import express from "express"
import { createOrder, getMyOrders, cancelMyOrder } from "../controllers/order.controller.js"
import { authenticate } from "../middleware/authenticate.js"

const router = express.Router()

router.post("/", createOrder)
router.get("/me", authenticate, getMyOrders)
router.post("/:id/cancel", authenticate, cancelMyOrder)

export default router