// src/controllers/userController.js

// [แก้ไขสมาชิก - เช่น เปลี่ยน Role]
export const updateUser = async (req, res) => {
    const { id } = req.params;
    const { username, email, role } = req.body;
    try {
        const user = await prisma.users.update({
            where: { id: BigInt(id) },
            data: { username, email, role, updated_at: new Date() }
        });
        res.json({ message: "User updated successfully", user });
    } catch (error) {
        res.status(500).json({ error: "Update failed" });
    }
};

// [ลบสมาชิก]
export const deleteUser = async (req, res) => {
    const { id } = req.params;
    try {
        // หากต้องการลบถาวร
        await prisma.users.delete({
            where: { id: BigInt(id) }
        });
        res.json({ message: "User deleted permanently" });
    } catch (error) {
        res.status(500).json({ error: "Delete failed. User might have active orders." });
    }
};