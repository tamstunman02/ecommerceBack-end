import prisma from "../lib/prisma.js"
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"
import crypto from "crypto"

const ACCESS_TOKEN_EXPIRES_IN = "1h"
const REFRESH_TOKEN_EXPIRES_DAYS = 7

const hashToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex")

const createAccessToken = (user) =>
  jwt.sign(
    {
      id: user.id.toString(),
      email: user.email,
      role: user.role
    },
    process.env.JWT_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRES_IN }
  )

const createRefreshToken = () => crypto.randomBytes(64).toString("hex")

const refreshExpiry = () => {
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_EXPIRES_DAYS)
  return expiresAt
}

export const register = async (req, res) => {
  try {
    const { username, email, password } = req.body

    if (!username || !email || !password) {
      return res.status(400).json({
        error: "username, email and password required"
      })
    }

    const existingUser = await prisma.users.findFirst({
      where: {
        OR: [
          { email },
          { username }
        ]
      }
    })

    if (existingUser) {
      return res.status(400).json({
        error: "Username or email already exists"
      })
    }

    const hashedPassword = await bcrypt.hash(password, 10)

    const newUser = await prisma.users.create({
      data: {
        username,
        email,
        password_hash: hashedPassword,
        role: "customer" // ปลอดภัยกว่า ไม่ให้สร้าง admin ผ่าน API
      }
    })

    res.status(201).json({
      message: "User registered successfully",
      id: newUser.id
    })

  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const login = async (req, res) => {
  try {
    const { email, password } = req.body

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password required" })
    }

    const user = await prisma.users.findUnique({
      where: { email }
    })

    if (!user) {
      return res.status(400).json({ error: "Invalid credentials" })
    }

    const isMatch = await bcrypt.compare(password, user.password_hash)

    if (!isMatch) {
      return res.status(400).json({ error: "Invalid credentials" })
    }

    const accessToken = createAccessToken(user)
    const refreshToken = createRefreshToken()
    const refreshTokenHash = hashToken(refreshToken)

    await prisma.refresh_tokens.create({
      data: {
        user_id: user.id,
        token_hash: refreshTokenHash,
        expires_at: refreshExpiry()
      }
    })

    res.json({ access_token: accessToken, refresh_token: refreshToken })

  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const getMe = async (req, res) => {
  try {
    const userId = BigInt(req.user.id)

    const user = await prisma.users.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        wallet_balance: true,
        created_at: true,
        updated_at: true
      }
    })

    if (!user) {
      return res.status(404).json({ error: "User not found" })
    }

    res.json({
      ...user,
      id: user.id.toString()
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const changePassword = async (req, res) => {
  try {
    const { current_password, new_password } = req.body

    if (!current_password || !new_password) {
      return res.status(400).json({ error: "current_password and new_password required" })
    }

    const user = await prisma.users.findUnique({
      where: { id: BigInt(req.user.id) }
    })

    if (!user) {
      return res.status(404).json({ error: "User not found" })
    }

    const isMatch = await bcrypt.compare(current_password, user.password_hash)
    if (!isMatch) {
      return res.status(400).json({ error: "Current password is incorrect" })
    }

    const hashedPassword = await bcrypt.hash(new_password, 10)

    await prisma.users.update({
      where: { id: BigInt(req.user.id) },
      data: {
        password_hash: hashedPassword,
        updated_at: new Date()
      }
    })

    res.json({ message: "Password updated successfully" })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const refreshToken = async (req, res) => {
  try {
    const { refresh_token } = req.body

    if (!refresh_token) {
      return res.status(400).json({ error: "refresh_token required" })
    }

    const tokenHash = hashToken(refresh_token)
    const now = new Date()

    const tokenRecord = await prisma.refresh_tokens.findFirst({
      where: {
        token_hash: tokenHash,
        revoked_at: null,
        expires_at: { gt: now }
      },
      include: {
        users: true
      }
    })

    if (!tokenRecord || !tokenRecord.users) {
      return res.status(401).json({ error: "Invalid refresh token" })
    }

    const accessToken = createAccessToken(tokenRecord.users)
    const newRefreshToken = createRefreshToken()
    const newRefreshHash = hashToken(newRefreshToken)

    await prisma.$transaction([
      prisma.refresh_tokens.update({
        where: { id: tokenRecord.id },
        data: { revoked_at: now, updated_at: now }
      }),
      prisma.refresh_tokens.create({
        data: {
          user_id: tokenRecord.user_id,
          token_hash: newRefreshHash,
          expires_at: refreshExpiry()
        }
      })
    ])

    res.json({
      access_token: accessToken,
      refresh_token: newRefreshToken
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}

export const logout = async (req, res) => {
  try {
    const { refresh_token } = req.body

    if (!refresh_token) {
      return res.status(400).json({ error: "refresh_token required" })
    }

    const tokenHash = hashToken(refresh_token)
    const now = new Date()

    await prisma.refresh_tokens.updateMany({
      where: {
        token_hash: tokenHash,
        revoked_at: null
      },
      data: {
        revoked_at: now,
        updated_at: now
      }
    })

    res.json({ message: "Logged out" })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
}