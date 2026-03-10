import prisma from "../lib/prisma.js"
import { getIO } from "../lib/socket.js"

export const placeBid = async (req, res) => {
  const { product_id, bid_amount } = req.body
  const userId = req.user?.id

  if (!product_id || bid_amount === undefined) {
    return res.status(400).json({ error: "ต้องส่ง product_id และ bid_amount" })
  }

  const amountNumber = Number(bid_amount)
  if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
    return res.status(400).json({ error: "bid_amount ไม่ถูกต้อง" })
  }

  try {
    const product = await prisma.products.findUnique({
      where: { id: BigInt(product_id) }
    })

    if (!product || product.deleted_at) {
      return res.status(404).json({ error: "ไม่พบสินค้า" })
    }

    if (product.type !== "auction") {
      return res.status(400).json({ error: "สินค้านี้ไม่ใช่การประมูล" })
    }

    if (product.status !== "active") {
      return res.status(400).json({ error: "การประมูลยังไม่เปิดใช้งาน" })
    }

    if (!product.auction_end_time || product.auction_end_time <= new Date()) {
      return res.status(400).json({ error: "การประมูลสิ้นสุดแล้ว" })
    }

    const currentHighest = product.current_highest_bid
      ? Number(product.current_highest_bid)
      : null
    const startPrice = product.auction_start_price
      ? Number(product.auction_start_price)
      : null
    const minStep = product.auction_min_step ? Number(product.auction_min_step) : 0

    if (currentHighest === null && startPrice === null) {
      return res.status(400).json({ error: "ยังไม่ได้ตั้งราคาเริ่มต้นประมูล" })
    }

    const minimumRequired =
      currentHighest === null ? startPrice : currentHighest + minStep

    if (amountNumber < minimumRequired) {
      return res.status(400).json({
        error: "ราคาบิดต่ำเกินไป",
        minimum_required: minimumRequired
      })
    }

    const result = await prisma.$transaction(async (tx) => {
      const updateResult = await tx.products.updateMany({
        where: {
          id: BigInt(product_id),
          bid_version: product.bid_version,
          status: "active",
          type: "auction"
        },
        data: {
          current_highest_bid: amountNumber,
          current_winner_id: BigInt(userId),
          bid_version: { increment: 1 }
        }
      })

      if (updateResult.count === 0) {
        return null
      }

      const bid = await tx.bids.create({
        data: {
          product_id: BigInt(product_id),
          user_id: BigInt(userId),
          bid_amount: amountNumber
        }
      })

      return bid
    })

    if (!result) {
      return res.status(409).json({ error: "มีการบิดพร้อมกัน กรุณาลองใหม่" })
    }

    const payload = {
      message: "วางบิดสำเร็จ",
      bid: result,
      current_highest_bid: amountNumber,
      current_winner_id: userId,
      auction_end_time: product.auction_end_time
    }

    try {
      const io = getIO()
      io.to(`product:${product_id}`).emit("bid:placed", {
        product_id,
        bid_id: result.id,
        bid_amount: amountNumber,
        current_highest_bid: amountNumber,
        current_winner_id: userId,
        auction_end_time: product.auction_end_time
      })
    } catch (error) {
      // Socket not initialized; ignore to avoid blocking response
    }

    return res.json(payload)
  } catch (error) {
    return res.status(500).json({ error: "วางบิดไม่สำเร็จ", details: error.message })
  }
}

export const getBidsByProduct = async (req, res) => {
  const { productId } = req.params

  try {
    const bids = await prisma.bids.findMany({
      where: { product_id: BigInt(productId) },
      orderBy: { bid_time: "desc" },
      include: {
        users: {
          select: {
            id: true,
            username: true,
            email: true
          }
        }
      }
    })

    res.json(bids)
  } catch (error) {
    res.status(500).json({ error: "ดึงข้อมูลบิดไม่สำเร็จ" })
  }
}

export const getMyBids = async (req, res) => {
  const userId = BigInt(req.user.id)

  try {
    const bids = await prisma.bids.findMany({
      where: { user_id: userId },
      orderBy: { bid_time: "desc" },
      include: {
        products: {
          select: {
            id: true,
            name: true,
            status: true,
            auction_end_time: true
          }
        }
      }
    })

    res.json(bids)
  } catch (error) {
    res.status(500).json({ error: "ดึงข้อมูลบิดไม่สำเร็จ" })
  }
}
