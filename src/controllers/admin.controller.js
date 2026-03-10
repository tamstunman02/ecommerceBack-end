import prisma from "../lib/prisma.js"
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';


const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const deleteProductImage = async (req, res) => {
    const { imageId } = req.params; // รับ ID ของรูปภาพที่จะลบ

    try {
        // 1. หาข้อมูลรูปภาพใน DB ก่อนเพื่อเอา Path ไปลบไฟล์จริง
        const image = await prisma.product_images.findUnique({
            where: { id: BigInt(imageId) }
        });

        if (!image) {
            return res.status(404).json({ error: "ไม่พบรูปภาพที่ต้องการลบ" });
        }

        // 2. ลบไฟล์จริงในเครื่อง (Path: /uploads/products/xyz.jpg)
        // ต้องต่อ Path ให้ถูกต้องจาก root ของโปรเจกต์
        const filePath = path.join(__dirname, '../..', image.image_url); 
        
        fs.unlink(filePath, (err) => {
            if (err) console.error("ไม่สามารถลบไฟล์จริงได้ (อาจไม่มีไฟล์อยู่):", err);
        });

        // 3. ลบข้อมูลออกจาก Database
        await prisma.product_images.delete({
            where: { id: BigInt(imageId) }
        });

        res.json({ message: "ลบรูปภาพเรียบร้อยแล้ว" });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "เกิดข้อผิดพลาดในการลบรูปภาพ" });
    }
};

export const addProductImages = async (req, res) => {
  const { id } = req.params;

  try {
    const productId = BigInt(id);

    const product = await prisma.products.findUnique({
      where: { id: productId },
      select: { id: true }
    });

    if (!product) {
      return res.status(404).json({ error: "ไม่พบสินค้า" });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: "ต้องอัปโหลดรูปอย่างน้อย 1 รูป" });
    }

    const mainIndexRaw = req.body.main_index;
    let mainIndex = null;
    if (mainIndexRaw !== undefined && mainIndexRaw !== null && mainIndexRaw !== "") {
      const parsed = Number(mainIndexRaw);
      if (Number.isNaN(parsed) || parsed < 0 || parsed >= req.files.length) {
        return res.status(400).json({ error: "main_index ไม่ถูกต้อง" });
      }
      mainIndex = parsed;
    }

    const [existingMain, maxSortOrder] = await Promise.all([
      prisma.product_images.findFirst({
        where: { product_id: productId, is_main: true },
        select: { id: true }
      }),
      prisma.product_images.aggregate({
        where: { product_id: productId },
        _max: { sort_order: true }
      })
    ]);

    const startOrder = (maxSortOrder._max.sort_order ?? 0) + 1;

    const imageData = req.files.map((file, index) => ({
      product_id: productId,
      image_url: `/uploads/products/${file.filename}`,
      is_main: mainIndex !== null ? index === mainIndex : (!existingMain && index === 0),
      sort_order: startOrder + index,
      file_size: file.size,
      mime_type: file.mimetype
    }));

    if (mainIndex !== null) {
      await prisma.product_images.updateMany({
        where: { product_id: productId },
        data: { is_main: false }
      });
    }

    await prisma.product_images.createMany({
      data: imageData
    });

    const images = await prisma.product_images.findMany({
      where: { product_id: productId },
      orderBy: [{ is_main: 'desc' }, { sort_order: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        image_url: true,
        is_main: true,
        sort_order: true,
        file_size: true,
        mime_type: true
      }
    });

    res.json({
      message: "เพิ่มรูปสินค้าเรียบร้อยแล้ว",
      images: images.map(image => ({
        ...image,
        id: image.id.toString()
      }))
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการเพิ่มรูปสินค้า" });
  }
};

export const updateProductImage = async (req, res) => {
  const { imageId } = req.params;

  try {
    const image = await prisma.product_images.findUnique({
      where: { id: BigInt(imageId) },
      select: {
        id: true,
        product_id: true,
        image_url: true
      }
    });

    if (!image) {
      return res.status(404).json({ error: "ไม่พบรูปภาพที่ต้องการแก้ไข" });
    }

    const updateData = {};

    if (req.file) {
      updateData.image_url = `/uploads/products/${req.file.filename}`;
      updateData.file_size = req.file.size;
      updateData.mime_type = req.file.mimetype;
    }

    const isMainRaw = req.body.is_main;
    if (isMainRaw !== undefined) {
      if (["true", "1", true].includes(isMainRaw)) {
        updateData.is_main = true;
      } else if (["false", "0", false].includes(isMainRaw)) {
        updateData.is_main = false;
      } else {
        return res.status(400).json({ error: "is_main ต้องเป็น true/false" });
      }
    }

    const sortOrderRaw = req.body.sort_order;
    if (sortOrderRaw !== undefined) {
      const parsed = Number(sortOrderRaw);
      if (Number.isNaN(parsed) || parsed < 0) {
        return res.status(400).json({ error: "sort_order ไม่ถูกต้อง" });
      }
      updateData.sort_order = parsed;
    }

    if (!req.file && Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: "ไม่มีข้อมูลให้แก้ไข" });
    }

    if (updateData.is_main === true) {
      await prisma.product_images.updateMany({
        where: { product_id: image.product_id },
        data: { is_main: false }
      });
    }

    const updatedImage = await prisma.product_images.update({
      where: { id: BigInt(imageId) },
      data: updateData,
      select: {
        id: true,
        image_url: true,
        is_main: true,
        sort_order: true,
        file_size: true,
        mime_type: true
      }
    });

    if (req.file) {
      const oldFilePath = path.join(__dirname, '../..', image.image_url);
      fs.unlink(oldFilePath, (err) => {
        if (err) console.error("ไม่สามารถลบไฟล์เดิมได้:", err);
      });
    }

    res.json({
      message: "แก้ไขรูปภาพเรียบร้อยแล้ว",
      image: {
        ...updatedImage,
        id: updatedImage.id.toString()
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "เกิดข้อผิดพลาดในการแก้ไขรูปภาพ" });
  }
};
export const createProductWithImages = async (req, res) => {
  try {
    const { name, price, description, category_id, stock_quantity } = req.body;
    
    // 1. สร้างสินค้าก่อน
    const product = await prisma.products.create({
      data: {
        name,
        price: parseFloat(price),
        description,
        category_id: BigInt(category_id),
        stock_quantity: stock_quantity !== undefined ? Number(stock_quantity) : 0
      }
    });

    let images = [];

    // 2. ถ้ามีการอัพโหลดรูปภาพเข้ามา (req.files จะเป็น Array)
    if (req.files && req.files.length > 0) {
      const imageData = req.files.map((file, index) => ({
        product_id: product.id,
        image_url: `/uploads/products/${file.filename}`,
        is_main: index === 0 // ให้รูปแรกเป็นรูปหลักโดยอัตโนมัติ
      }));

      // บันทึกรูปภาพทั้งหมดลงตาราง product_images
      await prisma.product_images.createMany({
        data: imageData
      });

      images = await prisma.product_images.findMany({
        where: { product_id: product.id },
        orderBy: [{ is_main: 'desc' }, { id: 'asc' }],
        select: {
          id: true,
          image_url: true,
          is_main: true,
          sort_order: true
        }
      });
    }

    res.json({
      message: "เพิ่มสินค้าและรูปภาพทั้งหมดสำเร็จ",
      product: {
        ...product,
        id: product.id.toString()
      },
      images: images.map(image => ({
        ...image,
        id: image.id.toString()
      }))
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const createProduct = async (req, res) => {
  try {
    const { name, price, description, category_id } = req.body;
    
    // ดึงชื่อไฟล์จาก multer (ถ้ามี)
    const image_url = req.file ? `/uploads/products/${req.file.filename}` : null;

    const product = await prisma.products.create({
      data: {
        name,
        price: parseFloat(price),
        description,
        category_id: BigInt(category_id),
        image_url: image_url, // บันทึก Path ของรูปภาพ
      }
    });

    res.json({ message: "เพิ่มสินค้าพร้อมรูปภาพสำเร็จ", product });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const getAdminStats = async (req, res) => {
    try {
        const [totalUsers, totalProducts, totalSales] = await Promise.all([
            prisma.users.count({ where: { role: 'customer' } }),
            prisma.products.count({ where: { deleted_at: null } }),
            prisma.orders.aggregate({
                _sum: { final_amount: true },
                where: { status: 'paid' }
            })
        ]);

        res.json({
            totalUsers,
            totalProducts,
            totalRevenue: totalSales._sum.final_amount || 0
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};
export const getAllCustomers = async (req, res) => {
    try {
        const customers = await prisma.users.findMany({
            where: {
                role: 'customer',
                deleted_at: null // เอาเฉพาะคนที่ยังไม่ถูกลบ
            },
            select: {
                id: true,
                username: true,
                email: true,
                wallet_balance: true,
                created_at: true,
                _count: {
                    select: { orders: true } // นับจำนวนออเดอร์ทั้งหมดของลูกค้าแต่ละคน
                }
            },
            orderBy: {
                created_at: 'desc' // เรียงจากสมาชิกใหม่ล่าสุด
            }
        });

        // แปลง BigInt เป็น String ก่อนส่งออก JSON
        const response = customers.map(user => ({
            ...user,
            id: user.id.toString(),
            order_count: user._count.orders
        }));

        res.json(response);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "ไม่สามารถดึงข้อมูลลูกค้าได้" });
    }
};

export const getCustomerAddresses = async (req, res) => {
    try {
        const { page = 1, limit = 20, search } = req.query
        const pageNumber = Math.max(Number(page) || 1, 1)
        const limitNumber = Math.min(Math.max(Number(limit) || 20, 1), 100)
        const skip = (pageNumber - 1) * limitNumber

        const whereCondition = {
            role: 'customer',
            deleted_at: null
        }

        if (search) {
            whereCondition.OR = [
                { username: { contains: String(search) } },
                { email: { contains: String(search) } }
            ]
        }

        const [customers, total] = await Promise.all([
            prisma.users.findMany({
                where: whereCondition,
                skip,
                take: limitNumber,
                orderBy: { created_at: 'desc' },
                select: {
                    id: true,
                    username: true,
                    email: true,
                    created_at: true,
                    user_addresses: {
                        where: { deleted_at: null },
                        orderBy: [{ is_default: 'desc' }, { created_at: 'desc' }],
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
                            country: true,
                            is_default: true,
                            created_at: true,
                            updated_at: true
                        }
                    }
                }
            }),
            prisma.users.count({ where: whereCondition })
        ])

        const data = customers.map((user) => ({
            ...user,
            id: user.id.toString(),
            user_addresses: user.user_addresses.map((address) => ({
                ...address,
                id: address.id.toString()
            }))
        }))

        res.json({
            data,
            pagination: {
                total,
                page: pageNumber,
                limit: limitNumber,
                totalPages: Math.ceil(total / limitNumber)
            }
        })
    } catch (error) {
        console.error(error)
        res.status(500).json({ error: "ไม่สามารถดึงข้อมูลที่อยู่ลูกค้าได้" })
    }
}

export const getCustomerDetail = async (req, res) => {
    const { id } = req.params; // รับ ID ลูกค้าจาก URL

    try {
        const customer = await prisma.users.findUnique({
            where: { id: BigInt(id) },
            include: {
                user_addresses: {
                    where: { deleted_at: null },
                    orderBy: [{ is_default: 'desc' }, { created_at: 'desc' }]
                },
                // ดึงรายการสั่งซื้อทั้งหมด
                orders: {
                    where: { status: 'paid' }, // เฉพาะที่จ่ายเงินแล้ว (หรือเอาทั้งหมดก็ได้)
                    include: {
                        order_items: {
                            include: {
                                products: true // ดูว่าใน order นั้นมีสินค้าชิ้นไหนบ้าง
                            }
                        }
                    }
                }
            }
        });

        if (!customer) {
            return res.status(404).json({ message: "ไม่พบข้อมูลลูกค้า" });
        }

        // จัดรูปแบบข้อมูลก่อนส่งกลับ (เพราะเราต้องการสรุปยอด)
        const response = {
            id: customer.id.toString(),
            username: customer.username,
            email: customer.email,
            wallet_balance: customer.wallet_balance, // ยอดเงินคงเหลือ
            addresses: customer.user_addresses.map(address => ({
                ...address,
                id: address.id.toString(),
                user_id: address.user_id.toString()
            })),
            purchase_history: customer.orders.map(order => ({
                order_id: order.id.toString(),
                total_amount: order.final_amount,
                date: order.created_at,
                items: order.order_items.map(item => ({
                    product_name: item.products.name,
                    quantity: item.quantity,
                    price: item.unit_price
                }))
            }))
        };

        res.json(response);
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "เกิดข้อผิดพลาดในการดึงข้อมูล" });
    }
};
export const getWalletTransactions = async (req, res) => {
  try {
    const transactions = await prisma.wallet_transactions.findMany({
      include: {
        users: {
          select: {
            id: true,
            username: true,
            email: true
          }
        }
      },
      orderBy: {
        created_at: 'desc'
      }
    })

    res.json(transactions)

  } catch (error) {
    res.status(500).json({ error: 'Server error' })
  }
}

export const getAllUsers = async (req, res) => {
  try {
    const users = await prisma.users.findMany({
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        created_at: true
      }
    })

    res.json(users)

  } catch (error) {
    console.error(error)
    res.status(500).json({ error: 'Server error' })
  }
}
export const getDashboardStats = async (req, res) => {
  try {
    const today = new Date()
    today.setHours(0, 0, 0, 0)

    const [
      totalProducts,
      totalOrders,
      revenueAggregate,
      todayOrders,
      todayRevenueAggregate,
      lowStockCount
    ] = await Promise.all([

      prisma.products.count({
        where: { deleted_at: null }
      }),

      prisma.orders.count({
        where: { deleted_at: null }
      }),

      prisma.orders.aggregate({
        _sum: { final_amount: true },
        where: {
          payment_status: "paid",
          deleted_at: null
        }
      }),

      prisma.orders.count({
        where: {
          created_at: { gte: today },
          deleted_at: null
        }
      }),

      prisma.orders.aggregate({
        _sum: { final_amount: true },
        where: {
          payment_status: "paid",
          created_at: { gte: today },
          deleted_at: null
        }
      }),

      prisma.products.count({
        where: {
          stock_quantity: { lte: 5 },
          deleted_at: null
        }
      })
    ])

    res.json({
      totalProducts,
      totalOrders,
      totalRevenue: Number(revenueAggregate._sum.final_amount || 0),
      todayOrders,
      todayRevenue: Number(todayRevenueAggregate._sum.final_amount || 0),
      lowStock: lowStockCount
    })

  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

const normalizeDateParam = (value) => {
  if (!value) return null
  const trimmed = String(value).trim().replace(/^"|"$/g, "")

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00`)
    if (!Number.isNaN(parsed.getTime())) {
      return trimmed
    }
  }

  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) {
    return null
  }

  return parsed.toISOString().slice(0, 10)
}

export const getSalesSummary = async (req, res) => {
  try {
    const { from, to } = req.query

    if (!from || !to) {
      return res.status(400).json({ error: "from และ to จำเป็นต้องระบุ" })
    }

    const fromDate = normalizeDateParam(from)
    const toDate = normalizeDateParam(to)
    if (!fromDate || !toDate) {
      return res.status(400).json({ error: "รูปแบบวันที่ต้องเป็น YYYY-MM-DD หรือ ISO" })
    }

    if (fromDate > toDate) {
      return res.status(400).json({ error: "from ต้องไม่มากกว่า to" })
    }

    const rows = await prisma.$queryRaw`
      SELECT
        DATE(created_at) AS date,
        COUNT(*) AS orders,
        COALESCE(SUM(final_amount), 0) AS revenue
      FROM orders
      WHERE payment_status = 'paid'
        AND deleted_at IS NULL
        AND DATE(created_at) BETWEEN ${fromDate} AND ${toDate}
      GROUP BY DATE(created_at)
      ORDER BY DATE(created_at) ASC
    `

    const days = rows.map((row) => ({
      date: row.date,
      orders: Number(row.orders || 0),
      revenue: Number(row.revenue || 0)
    }))

    const totalOrders = days.reduce((sum, item) => sum + item.orders, 0)
    const totalRevenue = days.reduce((sum, item) => sum + item.revenue, 0)

    res.json({
      from: fromDate,
      to: toDate,
      totalOrders,
      totalRevenue,
      days
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

const getRangeDates = (range) => {
  const now = new Date()
  if (range === "week") {
    const start = new Date(now)
    start.setDate(start.getDate() - 6)
    start.setHours(0, 0, 0, 0)
    return { start, end: now }
  }

  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  return { start, end: now }
}

export const getOverview = async (req, res) => {
  try {
    const range = req.query.range === "week" ? "week" : "today"
    const { start, end } = getRangeDates(range)

    const [ordersCount, revenueAggregate, newUsers] = await Promise.all([
      prisma.orders.count({
        where: {
          payment_status: "paid",
          created_at: { gte: start, lte: end },
          deleted_at: null
        }
      }),
      prisma.orders.aggregate({
        _sum: { final_amount: true },
        where: {
          payment_status: "paid",
          created_at: { gte: start, lte: end },
          deleted_at: null
        }
      }),
      prisma.users.count({
        where: {
          created_at: { gte: start, lte: end },
          deleted_at: null
        }
      })
    ])

    res.json({
      range,
      orders: ordersCount,
      revenue: Number(revenueAggregate._sum.final_amount || 0),
      new_users: newUsers
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const getQuickActions = async (req, res) => {
  try {
    const [pendingPaymentOrders, pendingShipmentOrders, pendingWithdrawals] =
      await Promise.all([
        prisma.orders.findMany({
          where: { payment_status: "unpaid", deleted_at: null },
          orderBy: { created_at: "desc" },
          take: 10,
          select: {
            id: true,
            user_id: true,
            final_amount: true,
            created_at: true
          }
        }),
        prisma.orders.findMany({
          where: { status: "paid", deleted_at: null },
          orderBy: { created_at: "desc" },
          take: 10,
          select: {
            id: true,
            user_id: true,
            final_amount: true,
            created_at: true
          }
        }),
        prisma.wallet_transactions.findMany({
          where: { type: "withdraw", status: "pending" },
          orderBy: { created_at: "desc" },
          take: 10,
          select: {
            id: true,
            user_id: true,
            amount: true,
            created_at: true
          }
        })
      ])

    res.json({
      pending_payment_orders: pendingPaymentOrders.length,
      pending_shipment_orders: pendingShipmentOrders.length,
      pending_withdrawals: pendingWithdrawals.length,
      items: {
        orders_pending_payment: pendingPaymentOrders,
        orders_pending_shipment: pendingShipmentOrders,
        wallet_withdraw_pending: pendingWithdrawals
      }
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const getTopProducts = async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 10
    const rows = await prisma.$queryRaw`
      SELECT
        p.id,
        p.name,
        SUM(oi.quantity) AS sold,
        COALESCE(SUM(oi.quantity * oi.unit_price), 0) AS revenue
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      JOIN products p ON p.id = oi.product_id
      WHERE o.payment_status = 'paid'
        AND o.deleted_at IS NULL
        AND p.deleted_at IS NULL
      GROUP BY p.id, p.name
      ORDER BY sold DESC
      LIMIT ${limit}
    `

    const data = rows.map((row) => ({
      id: row.id,
      name: row.name,
      sold: Number(row.sold || 0),
      revenue: Number(row.revenue || 0)
    }))

    res.json(data)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const getLowStockProducts = async (req, res) => {
  try {
    const threshold = Number(req.query.threshold) || 5
    const products = await prisma.products.findMany({
      where: {
        stock_quantity: { lte: threshold },
        deleted_at: null
      },
      orderBy: { stock_quantity: "asc" },
      take: 20,
      select: {
        id: true,
        name: true,
        stock_quantity: true
      }
    })

    res.json(products)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const getAuctionSummary = async (req, res) => {
  try {
    const endingInHours = Number(req.query.endingInHours) || 24
    const now = new Date()
    const endingSoonTime = new Date(now.getTime() + endingInHours * 60 * 60 * 1000)

    const [endingSoon, noBids] = await Promise.all([
      prisma.products.findMany({
        where: {
          type: "auction",
          status: "active",
          deleted_at: null,
          auction_end_time: { gte: now, lte: endingSoonTime }
        },
        orderBy: { auction_end_time: "asc" },
        take: 20,
        select: {
          id: true,
          name: true,
          auction_end_time: true,
          current_highest_bid: true
        }
      }),
      prisma.products.findMany({
        where: {
          type: "auction",
          status: "active",
          deleted_at: null,
          current_highest_bid: null
        },
        orderBy: { created_at: "desc" },
        take: 20,
        select: {
          id: true,
          name: true,
          auction_end_time: true
        }
      })
    ])

    res.json({
      ending_soon: endingSoon,
      no_bids: noBids
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const getAdminAuctions = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      status,
      search,
      endingInHours
    } = req.query

    const pageNumber = Math.max(Number(page) || 1, 1)
    const limitNumber = Math.min(Math.max(Number(limit) || 20, 1), 100)
    const skip = (pageNumber - 1) * limitNumber

    const whereCondition = {
      type: "auction",
      deleted_at: null
    }

    if (status) {
      whereCondition.status = status
    }

    if (search) {
      whereCondition.name = { contains: String(search) }
    }

    if (endingInHours) {
      const hours = Number(endingInHours)
      if (!Number.isNaN(hours) && hours > 0) {
        const now = new Date()
        const endingSoonTime = new Date(now.getTime() + hours * 60 * 60 * 1000)
        whereCondition.auction_end_time = { gte: now, lte: endingSoonTime }
      }
    }

    const [products, total] = await Promise.all([
      prisma.products.findMany({
        where: whereCondition,
        skip,
        take: limitNumber,
        orderBy: { created_at: "desc" },
        select: {
          id: true,
          category_id: true,
          name: true,
          description: true,
          status: true,
          auction_start_price: true,
          auction_min_step: true,
          auction_end_time: true,
          current_highest_bid: true,
          current_winner_id: true,
          image_url: true,
          created_at: true,
          updated_at: true,
          product_images: {
            select: {
              id: true,
              image_url: true,
              is_main: true,
              sort_order: true
            },
            orderBy: [{ is_main: "desc" }, { sort_order: "asc" }, { id: "asc" }]
          },
          users: {
            select: {
              id: true,
              username: true,
              email: true
            }
          },
          _count: {
            select: {
              bids: true
            }
          }
        }
      }),
      prisma.products.count({
        where: whereCondition
      })
    ])

    const data = products.map((product) => {
      const mainImage =
        product.product_images?.find((image) => image.is_main) ||
        product.product_images?.[0] ||
        null

      return {
        ...product,
        id: product.id.toString(),
        category_id: product.category_id?.toString(),
        current_winner_id: product.current_winner_id
          ? product.current_winner_id.toString()
          : null,
        current_winner: product.users
          ? {
              ...product.users,
              id: product.users.id.toString()
            }
          : null,
        bids_count: product._count?.bids || 0,
        main_image_url: mainImage?.image_url || product.image_url || null
      }
    })

    res.json({
      data,
      pagination: {
        total,
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(total / limitNumber)
      }
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const getAdminAuctionDetail = async (req, res) => {
  const { id } = req.params
  const { bidsLimit = 50 } = req.query

  try {
    const productId = BigInt(id)
    const limitNumber = Math.min(Math.max(Number(bidsLimit) || 50, 1), 200)

    const product = await prisma.products.findFirst({
      where: {
        id: productId,
        type: "auction",
        deleted_at: null
      },
      select: {
        id: true,
        category_id: true,
        name: true,
        description: true,
        status: true,
        auction_start_price: true,
        auction_min_step: true,
        auction_end_time: true,
        current_highest_bid: true,
        current_winner_id: true,
        image_url: true,
        created_at: true,
        updated_at: true,
        product_images: {
          select: {
            id: true,
            image_url: true,
            is_main: true,
            sort_order: true
          },
          orderBy: [{ is_main: "desc" }, { sort_order: "asc" }, { id: "asc" }]
        },
        users: {
          select: {
            id: true,
            username: true,
            email: true
          }
        },
        bids: {
          orderBy: { bid_time: "desc" },
          take: limitNumber,
          select: {
            id: true,
            bid_amount: true,
            bid_time: true,
            user_id: true,
            users: {
              select: {
                id: true,
                username: true,
                email: true
              }
            }
          }
        },
        _count: {
          select: {
            bids: true
          }
        }
      }
    })

    if (!product) {
      return res.status(404).json({ error: "ไม่พบสินค้าประมูล" })
    }

    const mainImage =
      product.product_images?.find((image) => image.is_main) ||
      product.product_images?.[0] ||
      null

    const minimumRequired =
      product.current_highest_bid === null
        ? product.auction_start_price
        : product.auction_min_step
        ? Number(product.current_highest_bid) + Number(product.auction_min_step)
        : product.current_highest_bid

    res.json({
      ...product,
      id: product.id.toString(),
      category_id: product.category_id?.toString(),
      current_winner_id: product.current_winner_id
        ? product.current_winner_id.toString()
        : null,
      current_winner: product.users
        ? {
            ...product.users,
            id: product.users.id.toString()
          }
        : null,
      bids_count: product._count?.bids || 0,
      main_image_url: mainImage?.image_url || product.image_url || null,
      minimum_required: minimumRequired,
      bids: product.bids.map((bid) => ({
        ...bid,
        id: bid.id.toString(),
        user_id: bid.user_id.toString(),
        users: bid.users
          ? {
              ...bid.users,
              id: bid.users.id.toString()
            }
          : null
      }))
    })
  } catch (error) {
    res.status(500).json({ error: "ดึงข้อมูลประมูลไม่สำเร็จ" })
  }
}

export const getAdminShipments = async (req, res) => {
  try {
    const { page = 1, limit = 20, status, search } = req.query

    const pageNumber = Math.max(Number(page) || 1, 1)
    const limitNumber = Math.min(Math.max(Number(limit) || 20, 1), 100)
    const skip = (pageNumber - 1) * limitNumber

    const whereCondition = {
      deleted_at: null,
      status: status || "paid"
    }

    if (search) {
      const orConditions = [
        { users: { username: { contains: String(search) } } },
        { users: { email: { contains: String(search) } } }
      ]

      const numericId = Number(search)
      if (!Number.isNaN(numericId)) {
        orConditions.unshift({ id: BigInt(search) })
      }

      whereCondition.OR = orConditions
    }

    const [orders, total] = await Promise.all([
      prisma.orders.findMany({
        where: whereCondition,
        skip,
        take: limitNumber,
        orderBy: { created_at: "desc" },
        select: {
          id: true,
          user_id: true,
          total_amount: true,
          final_amount: true,
          status: true,
          payment_status: true,
          created_at: true,
          updated_at: true,
          shipped_at: true,
          users: {
            select: {
              id: true,
              username: true,
              email: true
            }
          },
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
                  id: true,
                  name: true,
                  description: true,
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
      }),
      prisma.orders.count({
        where: whereCondition
      })
    ])

    const data = orders.map((order) => ({
      ...order,
      id: order.id.toString(),
      user_id: order.user_id.toString(),
      users: order.users
        ? {
            ...order.users,
            id: order.users.id.toString()
          }
        : null,
      shipping_address: order.shipping_address
        ? {
            ...order.shipping_address,
            id: order.shipping_address.id.toString()
          }
        : null,
      order_items: order.order_items.map((item) => {
        const mainImage =
          item.products?.product_images?.find((image) => image.is_main) ||
          item.products?.product_images?.[0] ||
          null
        return {
          ...item,
          id: item.id.toString(),
          product_id: item.product_id.toString(),
          products: item.products
            ? {
                ...item.products,
                id: item.products.id.toString(),
                main_image_url:
                  mainImage?.image_url || item.products.image_url || null
              }
            : null
        }
      })
    }))

    res.json({
      data,
      pagination: {
        total,
        page: pageNumber,
        limit: limitNumber,
        totalPages: Math.ceil(total / limitNumber)
      }
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const getAdminShipmentDetail = async (req, res) => {
  const { id } = req.params

  try {
    const order = await prisma.orders.findFirst({
      where: {
        id: BigInt(id),
        deleted_at: null
      },
      select: {
        id: true,
        user_id: true,
        total_amount: true,
        final_amount: true,
        status: true,
        payment_status: true,
        created_at: true,
        updated_at: true,
        shipped_at: true,
        users: {
          select: {
            id: true,
            username: true,
            email: true
          }
        },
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
                id: true,
                name: true,
                description: true,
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

    if (!order) {
      return res.status(404).json({ error: "ไม่พบออเดอร์" })
    }

    const data = {
      ...order,
      id: order.id.toString(),
      user_id: order.user_id.toString(),
      users: order.users
        ? {
            ...order.users,
            id: order.users.id.toString()
          }
        : null,
      shipping_address: order.shipping_address
        ? {
            ...order.shipping_address,
            id: order.shipping_address.id.toString()
          }
        : null,
      order_items: order.order_items.map((item) => {
        const mainImage =
          item.products?.product_images?.find((image) => image.is_main) ||
          item.products?.product_images?.[0] ||
          null
        return {
          ...item,
          id: item.id.toString(),
          product_id: item.product_id.toString(),
          products: item.products
            ? {
                ...item.products,
                id: item.products.id.toString(),
                main_image_url:
                  mainImage?.image_url || item.products.image_url || null
              }
            : null
        }
      })
    }

    res.json(data)
  } catch (error) {
    res.status(500).json({ error: "ดึงข้อมูลออเดอร์ไม่สำเร็จ" })
  }
}

export const markOrderShipped = async (req, res) => {
  const { id } = req.params
  try {
    const now = new Date()
    const result = await prisma.orders.updateMany({
      where: {
        id: BigInt(id),
        deleted_at: null
      },
      data: {
        status: "shipped",
        shipped_at: now,
        updated_at: now
      }
    })

    if (result.count === 0) {
      return res.status(404).json({ error: "ไม่พบออเดอร์" })
    }

    res.json({ message: "อัปเดตสถานะจัดส่งแล้ว", shipped_at: now })
  } catch (error) {
    res.status(500).json({ error: "อัปเดตสถานะไม่สำเร็จ" })
  }
}

export const getSystemAlerts = async (req, res) => {
  try {
    const days = Number(req.query.days) || 7
    const since = new Date()
    since.setDate(since.getDate() - days)

    const [failedTransactions, disabledProducts] = await Promise.all([
      prisma.wallet_transactions.findMany({
        where: { status: "failed", created_at: { gte: since } },
        orderBy: { created_at: "desc" },
        take: 10,
        select: {
          id: true,
          user_id: true,
          type: true,
          amount: true,
          created_at: true,
          users: {
            select: {
              id: true,
              username: true,
              email: true
            }
          }
        }
      }),
      prisma.products.findMany({
        where: {
          deleted_at: { not: null }
        },
        orderBy: { deleted_at: "desc" },
        take: 10,
        select: {
          id: true,
          name: true,
          status: true,
          deleted_at: true
        }
      })
    ])

    res.json({
      failed_transactions: failedTransactions,
      disabled_products: disabledProducts
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// แก้ไขสินค้า
export const updateProduct = async (req, res) => {
    const { id } = req.params;
    const {
        name,
        description,
        price,
        stock_quantity,
        category_id,
        type,
        status,
        auction_start_price,
        auction_min_step,
        auction_end_time,
        image_url
    } = req.body
    try {
        const product = await prisma.products.update({
            where: { id: BigInt(id) },
            data: {
                name,
                description,
                price: price !== undefined ? Number(price) : undefined,
                stock_quantity: stock_quantity !== undefined ? Number(stock_quantity) : undefined,
                category_id: category_id ? BigInt(category_id) : undefined,
                type,
                status,
                auction_start_price:
                    auction_start_price !== undefined ? Number(auction_start_price) : undefined,
                auction_min_step:
                    auction_min_step !== undefined ? Number(auction_min_step) : undefined,
                auction_end_time: auction_end_time ? new Date(auction_end_time) : undefined,
                image_url,
                updated_at: new Date()
            }
        });
        res.json({ message: "Product updated", product });
    } catch (error) {
        res.status(500).json({ error: "Update failed" });
    }
};

// ลบสินค้า (Soft Delete)
export const deleteProduct = async (req, res) => {
    const { id } = req.params;
    try {
        await prisma.products.update({
            where: { id: BigInt(id) },
            data: { deleted_at: new Date() } // มาร์คไว้ว่าลบแล้ว ข้อมูลเดิมใน Order จะไม่หาย
        });
        res.json({ message: "Product deleted" });
    } catch (error) {
        res.status(500).json({ error: "Delete failed" });
    }
};

// แก้ไขสมาชิก (เช่น เปลี่ยน Role)
export const updateUser = async (req, res) => {
    const { id } = req.params;
    const { role, username } = req.body;
    try {
        const user = await prisma.users.update({
            where: { id: BigInt(id) },
            data: { role, username, updated_at: new Date() }
        });
        res.json({ message: "User updated", user });
    } catch (error) {
        if (error?.code === "P2002") {
            return res.status(400).json({ error: "ชื่อผู้ใช้ซ้ำ กรุณาใช้ชื่ออื่น" });
        }
        res.status(500).json({ error: "Update failed", details: error.message });
    }
};

// ลบสมาชิก
export const deleteUser = async (req, res) => {
    const { id } = req.params;
    try {
        await prisma.users.delete({ where: { id: BigInt(id) } });
        res.json({ message: "User deleted permanently" });
    } catch (error) {
        res.status(500).json({ error: "Delete failed" });
    }
};