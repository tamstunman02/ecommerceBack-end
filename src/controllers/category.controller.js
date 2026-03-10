// src/controllers/category.controller.js
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

// 1. ดึงหมวดหมู่ทั้งหมด
export const getCategories = async (req, res) => {
    try {
        const categories = await prisma.categories.findMany({
            where: { deleted_at: null }
        });
        res.json(categories.map(cat => ({ ...cat, id: cat.id.toString() })));
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

// 2. ดึงหมวดหมู่ตาม ID (ต้องมีเพื่อให้ import ไม่พัง)
export const getCategoryById = async (req, res) => {
    try {
        const { id } = req.params;
        const category = await prisma.categories.findUnique({
            where: { id: BigInt(id) }
        });
        if (!category) return res.status(404).json({ error: "ไม่พบหมวดหมู่" });
        res.json({ ...category, id: category.id.toString() });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

// 3. สร้างหมวดหมู่
export const createCategory = async (req, res) => {
    try {
        const { name } = req.body;
        const category = await prisma.categories.create({ data: { name } });
        res.status(201).json({ ...category, id: category.id.toString() });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

// 4. แก้ไขหมวดหมู่
export const updateCategory = async (req, res) => {
    try {
        const { id } = req.params;
        const { name } = req.body;
        const category = await prisma.categories.update({
            where: { id: BigInt(id) },
            data: { name, updated_at: new Date() }
        });
        res.json({ ...category, id: category.id.toString() });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};

// 5. ลบหมวดหมู่ (🔥 ตัวเจ้าปัญหาที่ฟ้อง Error)
export const deleteCategory = async (req, res) => {
    try {
        const { id } = req.params;
        // แนะนำให้ทำ Soft Delete
        await prisma.categories.update({
            where: { id: BigInt(id) },
            data: { deleted_at: new Date() }
        });
        res.json({ message: "ลบหมวดหมู่สำเร็จ" });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
};