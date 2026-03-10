import prisma from "../lib/prisma.js"

const parseBoolean = (value) => {
  if (value === true || value === "true" || value === "1" || value === 1) {
    return true
  }
  if (value === false || value === "false" || value === "0" || value === 0) {
    return false
  }
  return undefined
}

export const createAddress = async (req, res) => {
  try {
    const userId = BigInt(req.user.id)
    const {
      recipient_name,
      phone,
      address_line1,
      address_line2,
      subdistrict,
      district,
      province,
      postal_code,
      country,
      is_default
    } = req.body

    if (!recipient_name || !phone || !address_line1) {
      return res.status(400).json({
        error: "recipient_name, phone และ address_line1 จำเป็นต้องระบุ"
      })
    }

    const defaultFlag = parseBoolean(is_default)
    if (is_default !== undefined && defaultFlag === undefined) {
      return res.status(400).json({ error: "is_default ต้องเป็น true/false" })
    }

    let shouldBeDefault = defaultFlag
    if (shouldBeDefault === undefined) {
      const existingCount = await prisma.user_addresses.count({
        where: { user_id: userId, deleted_at: null }
      })
      if (existingCount === 0) {
        shouldBeDefault = true
      } else {
        shouldBeDefault = false
      }
    }

    if (shouldBeDefault) {
      await prisma.user_addresses.updateMany({
        where: { user_id: userId, deleted_at: null },
        data: { is_default: false }
      })
    }

    const address = await prisma.user_addresses.create({
      data: {
        user_id: userId,
        recipient_name,
        phone,
        address_line1,
        address_line2: address_line2 || null,
        subdistrict: subdistrict || null,
        district: district || null,
        province: province || null,
        postal_code: postal_code || null,
        country: country || "Thailand",
        is_default: shouldBeDefault
      }
    })

    res.status(201).json({
      message: "บันทึกที่อยู่สำเร็จ",
      address: {
        ...address,
        id: address.id.toString(),
        user_id: address.user_id.toString()
      }
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const updateAddress = async (req, res) => {
  try {
    const userId = BigInt(req.user.id)
    const addressId = BigInt(req.params.id)
    const {
      recipient_name,
      phone,
      address_line1,
      address_line2,
      subdistrict,
      district,
      province,
      postal_code,
      country,
      is_default
    } = req.body

    const address = await prisma.user_addresses.findFirst({
      where: { id: addressId, user_id: userId, deleted_at: null }
    })

    if (!address) {
      return res.status(404).json({ error: "ไม่พบที่อยู่" })
    }

    const updateData = {}

    if (recipient_name !== undefined) updateData.recipient_name = recipient_name
    if (phone !== undefined) updateData.phone = phone
    if (address_line1 !== undefined) updateData.address_line1 = address_line1
    if (address_line2 !== undefined) updateData.address_line2 = address_line2 || null
    if (subdistrict !== undefined) updateData.subdistrict = subdistrict || null
    if (district !== undefined) updateData.district = district || null
    if (province !== undefined) updateData.province = province || null
    if (postal_code !== undefined) updateData.postal_code = postal_code || null
    if (country !== undefined) updateData.country = country || "Thailand"

    const defaultFlag = parseBoolean(is_default)
    if (is_default !== undefined && defaultFlag === undefined) {
      return res.status(400).json({ error: "is_default ต้องเป็น true/false" })
    }
    if (defaultFlag !== undefined) {
      updateData.is_default = defaultFlag
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: "ไม่มีข้อมูลให้แก้ไข" })
    }

    if (updateData.is_default === true) {
      await prisma.user_addresses.updateMany({
        where: { user_id: userId, deleted_at: null },
        data: { is_default: false }
      })
    }

    updateData.updated_at = new Date()

    const updated = await prisma.user_addresses.update({
      where: { id: addressId },
      data: updateData
    })

    res.json({
      message: "แก้ไขที่อยู่สำเร็จ",
      address: {
        ...updated,
        id: updated.id.toString(),
        user_id: updated.user_id.toString()
      }
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const getMyAddresses = async (req, res) => {
  try {
    const userId = BigInt(req.user.id)

    const addresses = await prisma.user_addresses.findMany({
      where: { user_id: userId, deleted_at: null },
      orderBy: [{ is_default: "desc" }, { created_at: "desc" }]
    })

    res.json(
      addresses.map((address) => ({
        ...address,
        id: address.id.toString(),
        user_id: address.user_id.toString()
      }))
    )
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}
