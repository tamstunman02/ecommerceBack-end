import express from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeAdmin } from '../middleware/authorizeAdmin.js';
import { getCategories, getCategoryById,createCategory, updateCategory, deleteCategory } from '../controllers/category.controller.js';

const router = express.Router();

/**
 * --- Public Routes ---
 * ส่วนที่ใครก็เข้าถึงได้ (เช่น หน้าแรกของผู้ใช้งานที่ต้องการดึงหมวดหมู่ไปโชว์)
 */
router.get('/', getCategories); 
router.get('/:id', getCategoryById);

/**
 * --- Admin Only Routes ---
 * ส่วนที่ต้อง Login และเป็น Admin เท่านั้นถึงจะจัดการได้
 */
router.post('/', authenticate, authorizeAdmin, createCategory);
router.put('/:id', authenticate, authorizeAdmin, updateCategory);
router.delete('/:id', authenticate, authorizeAdmin, deleteCategory);

export default router;