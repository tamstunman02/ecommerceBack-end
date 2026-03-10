import express from "express"
import { authenticate } from "../middleware/authenticate.js"
import {
  placeBid,
  getBidsByProduct,
  getMyBids
} from "../controllers/bid.controller.js"

const router = express.Router()

router.post("/", authenticate, placeBid)
router.get("/product/:productId", getBidsByProduct)
router.get("/my", authenticate, getMyBids)

export default router
