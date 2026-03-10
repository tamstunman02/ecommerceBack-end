import express from "express"
import { authenticate } from "../middleware/authenticate.js"
import { createAddress, updateAddress, getMyAddresses } from "../controllers/address.controller.js"

const router = express.Router()

router.post("/", authenticate, createAddress)
router.get("/", authenticate, getMyAddresses)
router.put("/:id", authenticate, updateAddress)

export default router
