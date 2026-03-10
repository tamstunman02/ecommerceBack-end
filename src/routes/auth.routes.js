import express from 'express'
import { register, login, getMe, changePassword, refreshToken, logout } from '../controllers/auth.controller.js'
import { authenticate } from '../middleware/authenticate.js'

const router = express.Router()

router.post('/register', register)
router.post('/login', login)
router.post('/refresh', refreshToken)
router.post('/logout', logout)
router.get('/getme', authenticate, getMe)
router.post('/change-password', authenticate, changePassword)

export default router