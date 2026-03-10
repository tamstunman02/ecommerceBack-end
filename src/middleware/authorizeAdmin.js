export const authorizeAdmin = (req, res, next) => {
    console.log("User Info from Token:", req.user); // ดูว่ามีค่าไหม
    
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Forbidden: Admin only' });
    }
    next();
};