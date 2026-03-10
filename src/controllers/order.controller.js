import prisma from '../lib/prisma.js'

export const createOrder = async (req, res) => {
  try {
    const { user_id, items, shipping_address_id } = req.body
    // items = [{ product_id, quantity }]

    const result = await prisma.$transaction(async (tx) => {
      let shippingAddressId = null
      if (shipping_address_id !== undefined && shipping_address_id !== null) {
        const address = await tx.user_addresses.findFirst({
          where: {
            id: BigInt(shipping_address_id),
            user_id: BigInt(user_id),
            deleted_at: null
          },
          select: { id: true }
        })

        if (!address) {
          throw new Error("ที่อยู่จัดส่งไม่ถูกต้อง")
        }

        shippingAddressId = BigInt(shipping_address_id)
      }

      let totalAmount = 0
      const orderItems = []

      for (const item of items) {

        const product = await tx.products.findUnique({
          where: { id: BigInt(item.product_id) }
        })

        if (!product) {
          throw new Error("Product not found")
        }

        if (product.stock_quantity < item.quantity) {
          throw new Error(`Not enough stock for ${product.name}`)
        }

        const unitPrice = Number(product.price)

        // 🔥 ตัด stock
        await tx.products.update({
          where: { id: BigInt(item.product_id) },
          data: {
            stock_quantity: {
              decrement: item.quantity
            }
          }
        })

        totalAmount += unitPrice * item.quantity
        orderItems.push({
          product_id: BigInt(item.product_id),
          quantity: item.quantity,
          unit_price: unitPrice
        })

        // 🔥 บันทึก inventory log
        await tx.inventory_logs.create({
          data: {
            product_id: BigInt(item.product_id),
            change_amount: -item.quantity,
            reason: "sale"
          }
        })
      }

      const user = await tx.users.findUnique({
        where: { id: BigInt(user_id) },
        select: { wallet_balance: true }
      })

      if (!user) {
        throw new Error("User not found")
      }

      if (Number(user.wallet_balance) < totalAmount) {
        throw new Error("ยอดเงินไม่เพียงพอ")
      }

      await tx.users.update({
        where: { id: BigInt(user_id) },
        data: {
          wallet_balance: {
            decrement: totalAmount
          }
        }
      })

      await tx.wallet_transactions.create({
        data: {
          user_id: BigInt(user_id),
          amount: totalAmount,
          type: "withdraw",
          status: "completed",
          description: "Purchase order"
        }
      })

      const order = await tx.orders.create({
        data: {
          user_id: BigInt(user_id),
          total_amount: totalAmount,
          final_amount: totalAmount,
          status: "paid",
          payment_status: "paid",
          shipping_address_id: shippingAddressId,
          order_items: {
            create: orderItems
          }
        }
      })

      return order
    })

    res.status(201).json(result)

  } catch (error) {
    res.status(400).json({ error: error.message })
  }
}

export const getMyOrders = async (req, res) => {
  try {
    const userId = BigInt(req.user.id)

    const orders = await prisma.orders.findMany({
      where: { user_id: userId },
      orderBy: { created_at: "desc" },
      select: {
        id: true,
        total_amount: true,
        final_amount: true,
        status: true,
        payment_status: true,
        created_at: true,
        shipped_at: true,
        shipping_address: {
          select: {
            id: true,
            recipient_name: true,
            phone: true,
            address_line1: true,
            address_line2: true,
            subdistrict: true,
            district: true,
            province: true,
            postal_code: true,
            country: true
          }
        },
        order_items: {
          select: {
            id: true,
            product_id: true,
            quantity: true,
            unit_price: true,
            products: {
              select: {
                name: true,
                image_url: true,
                product_images: {
                  select: {
                    id: true,
                    image_url: true,
                    is_main: true,
                    sort_order: true
                  },
                  orderBy: [
                    { is_main: "desc" },
                    { sort_order: "asc" },
                    { id: "asc" }
                  ]
                }
              }
            }
          }
        }
      }
    })

    res.json(
      orders.map((order) => ({
        ...order,
        id: order.id.toString(),
        shipping_address: order.shipping_address
          ? {
              ...order.shipping_address,
              id: order.shipping_address.id.toString()
            }
          : null,
        order_items: order.order_items.map((item) => ({
          ...item,
          id: item.id.toString(),
          product_id: item.product_id.toString()
        }))
      }))
    )
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const cancelMyOrder = async (req, res) => {
  try {
    const userId = BigInt(req.user.id)
    const orderId = BigInt(req.params.id)
    const now = new Date()

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.orders.findFirst({
        where: {
          id: orderId,
          user_id: userId,
          deleted_at: null
        },
        include: {
          order_items: true
        }
      })

      if (!order) {
        return { error: "ไม่พบออเดอร์", status: 404 }
      }

      if (order.status === "shipped" || order.shipped_at) {
        return { error: "ออเดอร์ถูกจัดส่งแล้ว ไม่สามารถยกเลิกได้", status: 400 }
      }

      if (order.status === "cancelled") {
        return { error: "ออเดอร์นี้ถูกยกเลิกไปแล้ว", status: 400 }
      }

      if (order.payment_status !== "paid") {
        return { error: "ออเดอร์นี้ยังไม่ชำระเงิน", status: 400 }
      }

      await tx.orders.update({
        where: { id: orderId },
        data: {
          status: "cancelled",
          updated_at: now
        }
      })

      for (const item of order.order_items) {
        await tx.products.update({
          where: { id: item.product_id },
          data: {
            stock_quantity: {
              increment: item.quantity
            }
          }
        })

        await tx.inventory_logs.create({
          data: {
            product_id: item.product_id,
            change_amount: item.quantity,
            reason: "restock"
          }
        })
      }

      await tx.users.update({
        where: { id: userId },
        data: {
          wallet_balance: {
            increment: Number(order.final_amount)
          }
        }
      })

      await tx.wallet_transactions.create({
        data: {
          user_id: userId,
          amount: Number(order.final_amount),
          type: "refund",
          status: "completed",
          description: `Refund for cancelled order #${order.id.toString()}`
        }
      })

      return { order_id: order.id.toString() }
    })

    if (result.error) {
      return res.status(result.status).json({ error: result.error })
    }

    return res.json({
      message: "ยกเลิกออเดอร์และคืนเครดิตเรียบร้อยแล้ว",
      order_id: result.order_id
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}