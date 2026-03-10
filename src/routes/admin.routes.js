import express from 'express';
import { authorizeAdmin } from '../middleware/authorizeAdmin.js';
import { authenticate } from '../middleware/authenticate.js';
import { uploadProductImage } from '../middleware/upload.js';
import {createProductWithImages,deleteProductImage,getAllCustomers,updateProduct, deleteProduct, updateUser, deleteUser,getCustomerDetail,getWalletTransactions, addProductImages, updateProductImage, getSalesSummary, getOverview, getQuickActions, getTopProducts, getLowStockProducts, getAuctionSummary, getSystemAlerts, getAdminAuctions, getAdminAuctionDetail, getAdminShipments, getAdminShipmentDetail, markOrderShipped, getCustomerAddresses } from '../controllers/admin.controller.js';
import { adminTopUpWallet } from '../controllers/walletController.js';

const router = express.Router();

// --- ส่วนของสมาชิก ---
router.put('/user/:id', authenticate, authorizeAdmin, updateUser);
router.delete('/user/:id', authenticate, authorizeAdmin, deleteUser);
router.get('/customer/:id', authenticate, authorizeAdmin, getCustomerDetail);
router.get('/customers', authenticate, authorizeAdmin, getAllCustomers);
router.get('/customers/addresses', authenticate, authorizeAdmin, getCustomerAddresses);
router.get('/customer/:id', authenticate, authorizeAdmin, getCustomerDetail);
router.get('/wallet-transactions', authenticate, authorizeAdmin, getWalletTransactions);
router.post('/wallet/topup', authenticate, authorizeAdmin, adminTopUpWallet);
router.get('/sales/summary', authenticate, authorizeAdmin, getSalesSummary);
router.get('/overview', authenticate, authorizeAdmin, getOverview);
router.get('/quick-actions', authenticate, authorizeAdmin, getQuickActions);
router.get('/products/top', authenticate, authorizeAdmin, getTopProducts);
router.get('/products/low-stock', authenticate, authorizeAdmin, getLowStockProducts);
router.get('/auctions/summary', authenticate, authorizeAdmin, getAuctionSummary);
router.get('/auctions', authenticate, authorizeAdmin, getAdminAuctions);
router.get('/auctions/:id', authenticate, authorizeAdmin, getAdminAuctionDetail);
router.get('/shipments', authenticate, authorizeAdmin, getAdminShipments);
router.get('/shipments/:id', authenticate, authorizeAdmin, getAdminShipmentDetail);
router.patch('/shipments/:id/ship', authenticate, authorizeAdmin, markOrderShipped);
router.get('/alerts', authenticate, authorizeAdmin, getSystemAlerts);


// --- ส่วนของสินค้า ---

// แก้ไขสินค้า
router.put('/product/:id', authenticate,authorizeAdmin, updateProduct);
router.delete('/product/:id', authenticate,authorizeAdmin, deleteProduct);
router.delete('/product/image/:imageId', authenticate, authorizeAdmin, deleteProductImage);
router.post('/product/:id/images', authenticate, authorizeAdmin, uploadProductImage.array('images', 5), addProductImages);
router.put('/product/image/:imageId', authenticate, authorizeAdmin, uploadProductImage.single('image'), updateProductImage);
router.post('/product', authenticate, authorizeAdmin, uploadProductImage.array('images', 5), createProductWithImages);
router.put('/product/:id', authenticate, authorizeAdmin, uploadProductImage.single('image'), updateProduct);



// --- ส่วนของสมาชิก ---
router.put('/user/:id', authenticate, authorizeAdmin, updateUser);
router.delete('/user/:id', authenticate, authorizeAdmin, deleteUser);


export default router;