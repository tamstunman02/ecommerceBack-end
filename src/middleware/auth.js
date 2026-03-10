import jwt from "jsonwebtoken"

export const authenticate = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Unauthorized" })
    }

    const token = authHeader.split(" ")[1]

    const decoded = jwt.verify(token, process.env.JWT_SECRET)

    // ใส่ user ลง request
    req.user = {
      id: decoded.id,
      role: decoded.role,
      email: decoded.email
    }

    next()

  } catch (error) {
    return res.status(401).json({ error: "Invalid or expired token" })
  }
}