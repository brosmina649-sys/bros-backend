// server.js
const express = require('express');
const cors = require('cors');
require('dotenv').config();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const app = express();

app.use(cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
    optionsSuccessStatus: 204
}));
app.use(express.json());

// الاتصال بـ MongoDB
const MONGO_URI = process.env.MONGO_URI;

mongoose.connect(MONGO_URI).then(() => {
    console.log("Connected to MongoDB successfully!");
}).catch(err => {
    console.error("Could not connect to MongoDB:", err);
});

// تعريف المخططات (Schemas)
const userSchema = new mongoose.Schema({
    fullName: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
});

const productSchema = new mongoose.Schema({
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    image: { type: String, required: true },
    sizes: [String],
    colors: [String],
    description: { type: String, required: true },
    category: String
});

const orderSchema = new mongoose.Schema({
    orderId: { type: String, required: true, unique: true },
    userId: { type: String, required: true },
    date: { type: Date, default: Date.now },
    total: { type: Number, required: true },
    status: { type: String, default: 'Pending' },
    shippingInfo: {
        fullName: String,
        address: String,
        city: String,
        postalCode: String,
        phoneNumber: String,
    },
    items: [{
        productId: String,
        name: String,
        quantity: Number,
        price: Number,
        size: String,
        color: String,
    }],
    paymentMethod: String,
    paymentDetails: Object,
});

// إنشاء النماذج (Models)
const User = mongoose.model('User', userSchema);
const Product = mongoose.model('Product', productSchema);
const Order = mongoose.model('Order', orderSchema);

// بيانات المنتجات الأولية (للتجربة)
const initialProducts = [
    {
        id: "prod1", name: "Classic T-Shirt", price: 200.00, image: "https://via.placeholder.com/400x400.png?text=T-Shirt",
        sizes: ["S", "M", "L", "XL"], colors: ["White", "Black"], description: "A classic T-shirt made from 100% cotton.", category: "Apparel"
    },
    {
        id: "prod2", name: "Leather Jacket", price: 1500.00, image: "https://via.placeholder.com/400x400.png?text=Jacket",
        sizes: ["M", "L", "XL"], colors: ["Brown", "Black"], description: "Stylish leather jacket for all seasons.", category: "Jackets"
    },
    {
        id: "prod3", name: "Running Shoes", price: 950.00, image: "https://via.placeholder.com/400x400.png?text=Shoes",
        sizes: ["40", "41", "42", "43"], colors: ["Red", "Blue"], description: "Comfortable running shoes for your daily workout.", category: "Footwear"
    }
];

// دالة لإضافة المنتجات الأولية إذا كانت قاعدة البيانات فارغة
async function seedProducts() {
    try {
        const count = await Product.countDocuments();
        if (count === 0) {
            await Product.insertMany(initialProducts);
            console.log("Initial products added to the database.");
        }
    } catch (error) {
        console.error("Error seeding products:", error);
    }
}
seedProducts();

// endpoints
// 6. تسجيل مستخدم جديد (Register)
app.post('/api/register', async (req, res) => {
    try {
        const { fullName, email, password } = req.body;
        
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(409).json({ message: 'Email already in use.' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const newUser = new User({ fullName, email, password: hashedPassword });
        await newUser.save();

        const token = jwt.sign({ userId: newUser._id }, process.env.JWT_SECRET, { expiresIn: '1h' });

        res.status(201).json({ message: 'User registered successfully!', user: newUser, token });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ message: 'Server error.' });
    }
});

// 7. تسجيل دخول المستخدم (Login)
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await User.findOne({ email });
        if (!user) {
            return res.status(401).json({ message: 'Invalid credentials.' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(401).json({ message: 'Invalid credentials.' });
        }

        const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '1h' });

        res.status(200).json({ message: 'Login successful!', user, token });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Server error.' });
    }
});

// 8. جلب جميع المنتجات (Get All Products)
app.get('/api/products', async (req, res) => {
    try {
        const products = await Product.find({});
        res.status(200).json(products);
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch products.' });
    }
});

// 9. جلب منتج واحد بالـ ID (Get Product by ID)
app.get('/api/products/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const product = await Product.findOne({ id });
        if (!product) {
            return res.status(404).json({ message: 'Product not found.' });
        }
        res.status(200).json(product);
    } catch (error) {
        res.status(500).json({ message: 'Failed to fetch product.' });
    }
});

// 10. إرسال طلب جديد (Submit New Order)
app.post('/api/orders', async (req, res) => {
    try {
        const { userId, items, shippingInfo, grandTotal, paymentMethod, paymentDetails } = req.body;

        const newOrder = new Order({
            orderId: `ORD-${Date.now()}`,
            userId,
            total: grandTotal,
            shippingInfo,
            items,
            paymentMethod,
            paymentDetails
        });
        await newOrder.save();

        res.status(201).json({ message: 'Order placed successfully!', orderId: newOrder.orderId, status: newOrder.status });
    } catch (error) {
        console.error('Order placement error:', error);
        res.status(500).json({ message: 'Server error placing order.' });
    }
});

// 11. جلب بيانات المستخدم وتاريخ الطلبات (Get User Profile and Orders)
app.get('/api/user/profile', async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) {
        return res.status(401).json({ message: 'No authorization token provided.' });
    }

    try {
        const decodedToken = jwt.verify(token, process.env.JWT_SECRET);
        const userId = decodedToken.userId;

        const user = await User.findById(userId).select('-password');
        if (!user) {
            return res.status(404).json({ message: 'User not found.' });
        }
        
        const orders = await Order.find({ userId: userId }).sort({ date: -1 });

        res.status(200).json({ user, orders });
    } catch (error) {
        console.error('Profile fetch error:', error);
        res.status(401).json({ message: 'Invalid or expired token.' });
    }
});

// 12. تشغيل الخادم
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
});