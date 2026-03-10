// src/controllers/walletController.js
import prisma from "../lib/prisma.js"

export const topUpWallet = async (req, res) => {
    const { amount, user_id } = req.body;
    const isAdmin = req.user?.role === "admin"
    const targetUserId = isAdmin && user_id ? user_id : req.user.id

    try {
        const amountNumber = Number(amount)
        if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
            return res.status(400).json({ error: "Invalid amount" })
        }

        // ใช้ Prisma Transaction เพื่อให้มั่นใจว่าเงินเข้ากระเป๋าและบันทึกประวัติสำเร็จพร้อมกัน
        const result = await prisma.$transaction(async (tx) => {
            // 1. เพิ่มยอดเงินใน User
            const updatedUser = await tx.users.update({
                where: { id: BigInt(targetUserId) },
                data: {
                    wallet_balance: { increment: amountNumber }
                }
            });

            // 2. บันทึกประวัติการเติมเงิน
            await tx.wallet_transactions.create({
                data: {
                    user_id: BigInt(targetUserId),
                    amount: amountNumber,
                    type: 'deposit',
                    status: 'completed',
                    description: 'Top up via Mobile Banking'
                }
            });

            return updatedUser;
        });

        const balance = result.wallet_balance?.toString?.() ?? result.wallet_balance
        res.json({
            message: "Top up successful",
            balance,
            user_id: BigInt(targetUserId).toString()
        });
    } catch (error) {
        res.status(500).json({ error: "Top up failed" });
    }
};

export const withdrawWallet = async (req, res) => {
  try {
    const userId = BigInt(req.user.id)
    const { amount } = req.body

    if (!amount || amount <= 0) {
      return res.status(400).json({ error: 'Invalid amount' })
    }

    const user = await prisma.users.findUnique({
      where: { id: userId }
    })

    if (user.wallet_balance < amount) {
      return res.status(400).json({ error: 'Insufficient balance' })
    }

    const result = await prisma.$transaction(async (tx) => {

      const transaction = await tx.wallet_transactions.create({
        data: {
          user_id: userId,
          amount,
          type: 'withdraw',
          status: 'completed',
          description: 'Wallet withdraw'
        }
      })

      await tx.users.update({
        where: { id: userId },
        data: {
          wallet_balance: {
            decrement: amount
          }
        }
      })

      return transaction
    })

    res.json({
      message: 'Withdraw successful',
      transaction: result
    })

  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Server error' })
  }
}

export const adminTopUpWallet = async (req, res) => {
  const { amount, user_id, type } = req.body

  try {
    if (!user_id) {
      return res.status(400).json({ error: "user_id is required" })
    }

    const amountNumber = Number(amount)
    if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
      return res.status(400).json({ error: "Invalid amount" })
    }

    if (!type || !["deposit", "withdraw"].includes(type)) {
      return res.status(400).json({ error: "type must be deposit or withdraw" })
    }

    const targetUserId = BigInt(user_id)

    const result = await prisma.$transaction(async (tx) => {
      if (type === "withdraw") {
        const user = await tx.users.findUnique({
          where: { id: targetUserId }
        })

        if (!user || user.wallet_balance < amountNumber) {
          return null
        }
      }

      const updatedUser = await tx.users.update({
        where: { id: targetUserId },
        data: {
          wallet_balance:
            type === "deposit"
              ? { increment: amountNumber }
              : { decrement: amountNumber }
        }
      })

      await tx.wallet_transactions.create({
        data: {
          user_id: targetUserId,
          amount: amountNumber,
          type,
          status: "completed",
          description: type === "deposit" ? "Admin top up" : "Admin withdraw"
        }
      })

      return updatedUser
    })

    if (!result) {
      return res.status(400).json({ error: "Insufficient balance" })
    }

    const balance = result.wallet_balance?.toString?.() ?? result.wallet_balance
    res.json({
      message: "Wallet updated successfully",
      balance,
      user_id: targetUserId.toString()
    })
  } catch (error) {
    res.status(500).json({ error: "Top up failed" })
  }
}