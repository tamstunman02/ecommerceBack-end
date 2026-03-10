import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()


export const createProduct = async (req, res) => {
  try {
    const {
      category_id,
      name,
      price,
      stock_quantity,
      type,
      auction_start_price,
      auction_min_step,
      auction_end_time
    } = req.body

    // ✅ Check required fields ก่อน
    if (
      category_id === undefined ||
      name === undefined ||
      price === undefined ||
      stock_quantity === undefined ||
      type === undefined
    ) {
      return res.status(400).json({
        error: "category_id, name, price, stock_quantity, type are required"
      })
    }

    // ✅ Validate type
    if (!["fixed", "auction"].includes(type)) {
      return res.status(400).json({
        error: "Invalid product type"
      })
    }

    // ✅ Validate numbers
    if (isNaN(price) || isNaN(stock_quantity)) {
      return res.status(400).json({
        error: "price and stock_quantity must be numbers"
      })
    }

    // ✅ Validate category exists
    const categoryExists = await prisma.categories.findUnique({
      where: { id: BigInt(category_id) }
    })

    if (!categoryExists) {
      return res.status(404).json({
        error: "Category not found"
      })
    }

    const product = await prisma.products.create({
      data: {
        category_id: BigInt(category_id),
        name: String(name),
        price: Number(price),
        stock_quantity: Number(stock_quantity),
        type,
        status: "active",
        auction_start_price:
          auction_start_price !== undefined ? Number(auction_start_price) : undefined,
        auction_min_step:
          auction_min_step !== undefined ? Number(auction_min_step) : undefined,
        auction_end_time: auction_end_time ? new Date(auction_end_time) : undefined
      }
    })

    res.status(201).json(product)

  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

// [แก้ไขสินค้า]
export const updateProduct = async (req, res) => {
    const { id } = req.params;
    const { name, description, price, stock_quantity, category_id, type, status } = req.body;
    
    try {
        const product = await prisma.products.update({
            where: { id: BigInt(id) },
            data: {
                name,
                description,
                price,
                stock_quantity,
                category_id: category_id ? BigInt(category_id) : undefined,
                type,
                status,
                updated_at: new Date()
            }
        });
        res.json({ message: "Product updated successfully", product });
    } catch (error) {
        res.status(500).json({ error: "Update failed", details: error.message });
    }
};

// [ลบสินค้า - Soft Delete]
export const deleteProduct = async (req, res) => {
    const { id } = req.params;
    try {
        await prisma.products.update({
            where: { id: BigInt(id) },
            data: { deleted_at: new Date() } 
        });
        res.json({ message: "Product moved to trash (Soft Delete)" });
    } catch (error) {
        res.status(500).json({ error: "Delete failed" });
    }
};

export const getProducts = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            type,
            status,
            search
        } = req.query

        const skip = (Number(page) - 1) * Number(limit)

        const whereCondition = {
            deleted_at: null
        }

        if (type) {
            whereCondition.type = type
        }

        if (status) {
            whereCondition.status = status
        }

        if (search) {
            whereCondition.name = {
                contains: search
            }
        }

        const [products, total] = await Promise.all([
            prisma.products.findMany({
                where: whereCondition,
                skip,
                take: Number(limit),
                orderBy: { created_at: 'desc' },
                select: {
                    id: true,
                    category_id: true,
                    name: true,
                    description: true,
                    price: true,
                    stock_quantity: true,
                    type: true,
                    status: true,
                        auction_start_price: true,
                        auction_min_step: true,
                    auction_end_time: true,
                    image_url: true,
                    created_at: true,
                    product_images: {
                        select: {
                            id: true,
                            image_url: true,
                            is_main: true,
                            sort_order: true
                        },
                        orderBy: [
                            { is_main: 'desc' },
                            { sort_order: 'asc' },
                            { id: 'asc' }
                        ]
                    }
                }
            }),
            prisma.products.count({
                where: whereCondition
            })
        ])

        const productsWithMainImage = products.map((product) => {
            const mainImage =
                product.product_images?.find((image) => image.is_main) ||
                product.product_images?.[0] ||
                null
            return {
                ...product,
                main_image_url: mainImage?.image_url || product.image_url || null
            }
        })

        res.json({
            data: productsWithMainImage,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                totalPages: Math.ceil(total / limit)
            }
        })

    } catch (error) {
        res.status(500).json({ error: error.message })
    }
}