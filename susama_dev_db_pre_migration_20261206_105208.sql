-- MariaDB dump 10.19  Distrib 10.4.28-MariaDB, for osx10.10 (x86_64)
--
-- Host: localhost    Database: susama_dev_db
-- ------------------------------------------------------
-- Server version	10.4.28-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `admin_users`
--

DROP TABLE IF EXISTS `admin_users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `admin_users` (
  `id` varchar(36) NOT NULL,
  `email` varchar(255) NOT NULL,
  `password` varchar(255) NOT NULL,
  `name` varchar(100) NOT NULL,
  `role` varchar(50) DEFAULT 'admin',
  `last_login` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `admin_users`
--

LOCK TABLES `admin_users` WRITE;
/*!40000 ALTER TABLE `admin_users` DISABLE KEYS */;
INSERT INTO `admin_users` VALUES ('32c88b52-c7bc-11f1-b9c3-66a69458c280','admin@susama.lk','$2b$10$pXJoZDVUmnrTm7AEbD/BteeVvah3zfStqMuhj5xJ8ckl8cfPCjFra','SUSÁMÁ Executive Admin','admin','2026-12-06 10:15:00','2026-10-14 10:44:14','2026-12-06 04:45:00');
/*!40000 ALTER TABLE `admin_users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `categories`
--

DROP TABLE IF EXISTS `categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `categories` (
  `id` varchar(36) NOT NULL,
  `name` varchar(100) NOT NULL,
  `slug` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `image_url` varchar(255) DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `sort_order` int(11) DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `categories`
--

LOCK TABLES `categories` WRITE;
/*!40000 ALTER TABLE `categories` DISABLE KEYS */;
INSERT INTO `categories` VALUES ('118af538-f2b1-4577-b416-b01bcc041c91','Curly Hair','curly-hair','Botanical, sulfate-free care crafted to hydrate, define, and bring out the natural bounce and shine of curly hair.','http://localhost:5001/uploads/categories/1796367568281-914276087.jpg',1,0,'2026-12-04 06:59:33','2026-12-04 06:59:33'),('c3f70dfe-73d2-4e85-a1c8-35f16dec4977','Hair Fragrance & Mists','hair-fragrance-mists','Refresh and scent your hair with delicate botanical notes like sandalwood and rose. Designed to leave hair smelling fresh and inviting throughout the day without weighing it down','http://localhost:5001/uploads/categories/1796371106911-431574773.png',1,0,'2026-12-04 07:39:36','2026-12-04 07:58:28'),('e9886be5-371c-454f-b677-d21556df72f7','Silky Hair','silky-hair','Smooth, detangle, and elevate your hair\'s natural flow. This sulfate-free botanical collection gently cleanses and conditions to leave hair soft, sleek, and effortlessly manageable.','http://localhost:5001/uploads/categories/1796367642198-927558502.jpg',1,0,'2026-12-04 07:00:44','2026-12-04 07:00:44');
/*!40000 ALTER TABLE `categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customers`
--

DROP TABLE IF EXISTS `customers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `customers` (
  `id` varchar(36) NOT NULL,
  `name` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `password_hash` varchar(255) DEFAULT NULL,
  `phone` varchar(50) DEFAULT NULL,
  `address_line1` varchar(255) DEFAULT NULL,
  `address_line2` varchar(255) DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `district` varchar(100) DEFAULT NULL,
  `postal_code` varchar(50) DEFAULT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `last_login` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_customer_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customers`
--

LOCK TABLES `customers` WRITE;
/*!40000 ALTER TABLE `customers` DISABLE KEYS */;
INSERT INTO `customers` VALUES ('cust_1796279861487_wvw5w8','sakuna','sakunasy5@gmail.com','$2b$10$56IS2oQyUrlYuVY27UNHAeCIMYF81bGPLgTbtjSrQ..sXnklTQc9e','8586596','iutpug','jbvjblbv','egrwg',NULL,NULL,1,'2026-12-04 13:50:24','2026-12-03 06:37:41','2026-12-04 09:32:58');
/*!40000 ALTER TABLE `customers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `newsletter_subscribers`
--

DROP TABLE IF EXISTS `newsletter_subscribers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `newsletter_subscribers` (
  `id` varchar(36) NOT NULL,
  `email` varchar(255) NOT NULL,
  `source` varchar(100) DEFAULT 'homepage_vip',
  `is_active` tinyint(1) DEFAULT 1,
  `subscribed_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `unsubscribed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  KEY `idx_subscriber_email` (`email`),
  KEY `idx_subscriber_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `newsletter_subscribers`
--

LOCK TABLES `newsletter_subscribers` WRITE;
/*!40000 ALTER TABLE `newsletter_subscribers` DISABLE KEYS */;
INSERT INTO `newsletter_subscribers` VALUES ('8caa61a1-b729-419b-9475-6609c3584443','vip.member@susama.lk','homepage_vip',1,'2026-10-11 21:34:35',NULL,'2026-10-11 21:34:35','2026-10-11 21:34:35'),('8e3819b6-1e8f-4761-819f-af083105f8fc','botanical@susama.lk','homepage_vip',1,'2026-10-11 21:30:54',NULL,'2026-10-11 21:30:54','2026-10-11 21:30:54'),('94e97d6b-e7a3-4095-9d16-a349c56b5da2','sakunasy5@gmail.com','homepage_vip',1,'2026-10-11 21:34:17',NULL,'2026-10-11 21:34:17','2026-10-11 21:34:17');
/*!40000 ALTER TABLE `newsletter_subscribers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `order_items`
--

DROP TABLE IF EXISTS `order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `order_items` (
  `id` varchar(36) NOT NULL,
  `order_id` varchar(36) NOT NULL,
  `product_id` varchar(36) DEFAULT NULL,
  `product_name` varchar(255) NOT NULL,
  `unit_price` decimal(10,2) NOT NULL,
  `quantity` int(11) NOT NULL,
  `line_total` decimal(10,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `order_id` (`order_id`),
  KEY `order_items_ibfk_2` (`product_id`),
  CONSTRAINT `order_items_ibfk_1` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `order_items_ibfk_2` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `order_items`
--

LOCK TABLES `order_items` WRITE;
/*!40000 ALTER TABLE `order_items` DISABLE KEYS */;
INSERT INTO `order_items` VALUES ('item_1796374627469_474omj','ord_1796374627464_beox3d','cc602a2e-7e63-48df-8684-bb1d3b3eebad','Susamá Sulfate Free Shampoo – Silky Hair',2490.00,1,2490.00),('item_1796376416349_sm8ctv','ord_1796376416343_2skiic','cc602a2e-7e63-48df-8684-bb1d3b3eebad','Susamá Sulfate Free Shampoo – Silky Hair',2490.00,1,2490.00),('item_1796376778817_rhc7ca','ord_1796376778809_wijzmg','cc602a2e-7e63-48df-8684-bb1d3b3eebad','Susamá Sulfate Free Shampoo – Silky Hair',2490.00,3,7470.00);
/*!40000 ALTER TABLE `order_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `orders`
--

DROP TABLE IF EXISTS `orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `orders` (
  `id` varchar(36) NOT NULL,
  `customer_id` varchar(36) NOT NULL,
  `order_number` varchar(100) NOT NULL,
  `subtotal` decimal(10,2) NOT NULL,
  `discount_amount` decimal(10,2) DEFAULT 0.00,
  `shipping_fee` decimal(10,2) DEFAULT 0.00,
  `total_amount` decimal(10,2) NOT NULL,
  `order_status` varchar(50) DEFAULT 'pending',
  `payment_status` varchar(50) DEFAULT 'unpaid',
  `payment_method` varchar(50) NOT NULL,
  `bank_transfer_ref` varchar(255) DEFAULT NULL,
  `bank_transfer_time` varchar(100) DEFAULT NULL,
  `customer_notes` text DEFAULT NULL,
  `admin_notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `order_number` (`order_number`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `orders_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `orders`
--

LOCK TABLES `orders` WRITE;
/*!40000 ALTER TABLE `orders` DISABLE KEYS */;
INSERT INTO `orders` VALUES ('ord_1796374627464_beox3d','cust_1796279861487_wvw5w8','SUS-2688513',2490.00,0.00,450.00,2940.00,'cancelled','unpaid','cod',NULL,NULL,NULL,NULL,'2026-12-04 08:57:07','2026-12-04 09:26:21'),('ord_1796376416343_2skiic','cust_1796279861487_wvw5w8','SUS-2639794',2490.00,0.00,450.00,2940.00,'pending','unpaid','cod',NULL,NULL,NULL,NULL,'2026-12-04 09:26:56','2026-12-04 09:36:03'),('ord_1796376778809_wijzmg','cust_1796279861487_wvw5w8','SUS-2688717',7470.00,0.00,450.00,7920.00,'cancelled','pending_verification','bank_transfer','100084924110',NULL,NULL,'no pay','2026-12-04 09:32:58','2026-12-04 09:38:51');
/*!40000 ALTER TABLE `orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_images`
--

DROP TABLE IF EXISTS `product_images`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `product_images` (
  `id` varchar(36) NOT NULL,
  `product_id` varchar(36) NOT NULL,
  `image_url` varchar(255) NOT NULL,
  `sort_order` int(11) DEFAULT 0,
  `is_primary` tinyint(1) DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `product_id` (`product_id`),
  CONSTRAINT `product_images_ibfk_1` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_images`
--

LOCK TABLES `product_images` WRITE;
/*!40000 ALTER TABLE `product_images` DISABLE KEYS */;
INSERT INTO `product_images` VALUES ('9fbae4c6-5736-42d8-826c-44a6dd4f4efe','cc602a2e-7e63-48df-8684-bb1d3b3eebad','http://localhost:5001/uploads/products/1796372301274-463450330.png',0,1);
/*!40000 ALTER TABLE `product_images` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `products`
--

DROP TABLE IF EXISTS `products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `products` (
  `id` varchar(36) NOT NULL,
  `category_id` varchar(36) NOT NULL,
  `name` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `sku` varchar(100) DEFAULT NULL,
  `short_description` text DEFAULT NULL,
  `full_description` text DEFAULT NULL,
  `ingredients` text DEFAULT NULL,
  `how_to_use` text DEFAULT NULL,
  `base_price` decimal(10,2) NOT NULL,
  `sale_price` decimal(10,2) DEFAULT NULL,
  `stock_quantity` int(11) DEFAULT 0,
  `is_in_stock` tinyint(1) DEFAULT 1,
  `is_featured` tinyint(1) DEFAULT 0,
  `is_new_arrival` tinyint(1) DEFAULT 0,
  `tag` varchar(50) DEFAULT NULL,
  `rating` decimal(2,1) DEFAULT 5.0,
  `reviews` int(11) DEFAULT 0,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`),
  UNIQUE KEY `sku` (`sku`),
  KEY `category_id` (`category_id`),
  CONSTRAINT `products_ibfk_1` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `products`
--

LOCK TABLES `products` WRITE;
/*!40000 ALTER TABLE `products` DISABLE KEYS */;
INSERT INTO `products` VALUES ('cc602a2e-7e63-48df-8684-bb1d3b3eebad','e9886be5-371c-454f-b677-d21556df72f7','Susamá Sulfate Free Shampoo – Silky Hair','susam-sulfate-free-shampoo-silky-hair','SUS-SH-SIL-200','A sulfate-free shampoo formulated with organic ingredients to provide deep nourishment, hydration, and revitalization for all hair types.','Nourish and Revitalize Your Hair Naturally. Introducing Susamá Silky Hair Sulfate Free Shampoo, specially formulated to bring out the best in your hair using nature\'s finest ingredients. Our unique blend of organic components works synergistically to provide deep nourishment, hydration, and revitalization for all hair types.','Organic Keratin Oil, Organic Argan Oil, Organic Virgin Coconut Oil, Organic Glycerin.','Apply to wet hair. Massage into a rich lather and rinse thoroughly. For best results, follow with Susamá Silky Hair Conditioner.',2490.00,NULL,50,1,1,1,'bestseller',5.0,0,1,'2026-12-04 08:19:28','2026-12-04 08:55:23');
/*!40000 ALTER TABLE `products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `promotions`
--

DROP TABLE IF EXISTS `promotions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `promotions` (
  `id` varchar(36) NOT NULL,
  `code` varchar(50) NOT NULL,
  `discount_type` varchar(50) NOT NULL,
  `discount_value` decimal(10,2) NOT NULL,
  `min_order_amount` decimal(10,2) DEFAULT NULL,
  `usage_limit` int(11) DEFAULT NULL,
  `usage_count` int(11) DEFAULT 0,
  `starts_at` datetime NOT NULL,
  `ends_at` datetime NOT NULL,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `promotions`
--

LOCK TABLES `promotions` WRITE;
/*!40000 ALTER TABLE `promotions` DISABLE KEYS */;
/*!40000 ALTER TABLE `promotions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `reviews`
--

DROP TABLE IF EXISTS `reviews`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `reviews` (
  `id` varchar(36) NOT NULL,
  `product_id` varchar(36) DEFAULT NULL,
  `review_type` enum('overall','product') NOT NULL DEFAULT 'product',
  `customer_name` varchar(150) NOT NULL,
  `customer_email` varchar(255) DEFAULT NULL,
  `rating` int(11) NOT NULL CHECK (`rating` >= 1 and `rating` <= 5),
  `title` varchar(255) DEFAULT NULL,
  `comment` text NOT NULL,
  `is_verified_purchase` tinyint(1) DEFAULT 1,
  `is_approved` tinyint(1) DEFAULT 1,
  `helpful_count` int(11) DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_product_approved` (`product_id`,`is_approved`),
  KEY `idx_rating` (`rating`),
  KEY `idx_review_type_approved` (`review_type`,`is_approved`),
  CONSTRAINT `reviews_ibfk_1` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `reviews`
--

LOCK TABLES `reviews` WRITE;
/*!40000 ALTER TABLE `reviews` DISABLE KEYS */;
/*!40000 ALTER TABLE `reviews` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `social_posts`
--

DROP TABLE IF EXISTS `social_posts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `social_posts` (
  `id` varchar(36) NOT NULL,
  `platform` enum('instagram','tiktok','facebook') NOT NULL DEFAULT 'instagram',
  `author` varchar(100) NOT NULL,
  `handle` varchar(100) NOT NULL,
  `verified` tinyint(1) DEFAULT 0,
  `avatar_url` text DEFAULT NULL,
  `image_url` text NOT NULL,
  `post_url` text NOT NULL,
  `caption` text NOT NULL,
  `likes_count` int(11) DEFAULT 0,
  `comments_count` int(11) DEFAULT 0,
  `product_name` varchar(150) DEFAULT NULL,
  `product_price` varchar(50) DEFAULT NULL,
  `product_id` varchar(36) DEFAULT NULL,
  `sort_order` int(11) DEFAULT 0,
  `is_active` tinyint(1) DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `social_posts`
--

LOCK TABLES `social_posts` WRITE;
/*!40000 ALTER TABLE `social_posts` DISABLE KEYS */;
INSERT INTO `social_posts` VALUES ('post-1','instagram','Ananya Perera','@ananya.curls',1,'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80','/social-card-1.jpg','https://www.instagram.com/p/DB-curl-elixir','Day 14 using the @susama Botanical Curl Elixir. The frizz is completely gone and my curl definition has never felt this bouncy! 🌀✨',12480,348,'Botanical Curl Elixir','LKR 4,200',NULL,1,1,'2026-10-11 10:44:27','2026-10-11 10:44:27'),('post-1791720362146','instagram','Instagram Creator','@community_curls',0,'https://ui-avatars.com/api/?name=Instagram+Creator&background=E1306C&color=fff','/social-card-1.jpg','https://www.instagram.com/p/DdKOGWEzKd0/?utm_source=ig_web_copy_link&psln=MzRlODBiNWFlZA==&srtk=MzRlODBiNWFlZA==','Watch customer transformation and hair ritual on Instagram',8500,90,NULL,NULL,NULL,0,1,'2026-10-11 12:06:02','2026-10-11 12:06:02'),('post-2','tiktok','Kavindi Silva','@kavindi_curls',1,'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=120&q=80','/social-card-2.jpg','https://www.tiktok.com/@kavindi_curls/video/72912345678','My complete wash-day routine with the Keratin Masque! The slip when detangling is unmatched. 10/10 Holy Grail 💆‍♀️🧴',28940,892,'Nourishing Curl Masque','LKR 3,850',NULL,2,1,'2026-10-11 10:44:27','2026-10-11 10:44:27'),('post-3','instagram','Salon Elixir Colombo','@salon_elixir.lk',1,'https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?auto=format&fit=crop&w=120&q=80','/social-card-3.jpg','https://www.instagram.com/p/DB-salon-transformation','Salon client transformation! Before & after Ceylon Keratin Infusion. Intense mirror shine without weighing down fine curls.',15320,412,'Keratin Repair Serum','LKR 4,800',NULL,3,1,'2026-10-11 10:44:27','2026-10-11 10:44:27'),('post-4','instagram','Ruwi Alwis','@ruwi.botanicals',0,'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=120&q=80','/social-card-4.jpg','https://www.instagram.com/p/DB-ruwi-botanical','Obsessed with the botanical fragrance of lotus & vetiver. Finally a clean Sri Lankan haircare brand made for tropical humidity! 🌸🌿',9840,195,'Botanical Scalp Elixir','LKR 3,900',NULL,4,1,'2026-10-11 10:44:27','2026-10-11 10:44:27'),('post-5','facebook','Dilini Kuruppu','@dilini.botanicals',1,'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=120&q=80','/social-card-3.jpg','https://www.facebook.com/watch/?v=123456789','Real salon transformation! Before & after Ceylon Keratin Infusion video on Facebook.',4320,118,NULL,NULL,NULL,5,1,'2026-10-11 11:57:41','2026-10-11 11:57:41');
/*!40000 ALTER TABLE `social_posts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `store_settings`
--

DROP TABLE IF EXISTS `store_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `store_settings` (
  `id` varchar(36) NOT NULL,
  `setting_key` varchar(100) NOT NULL,
  `setting_value` text NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `setting_key` (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `store_settings`
--

LOCK TABLES `store_settings` WRITE;
/*!40000 ALTER TABLE `store_settings` DISABLE KEYS */;
INSERT INTO `store_settings` VALUES ('32f56b90-c72b-11f1-b9c3-66a69458c280','free_shipping_threshold','7500'),('36e573f8-c72b-11f1-b9c3-66a69458c280','standard_shipping_fee','450'),('62510a22-c7b0-11f1-b9c3-66a69458c280','bank_name','Commercial Bank of Ceylon PLC'),('62525684-c7b0-11f1-b9c3-66a69458c280','bank_account_name','SUSÁMÁ (PVT) LTD'),('6252850a-c7b0-11f1-b9c3-66a69458c280','bank_account_number','1000 8492 4110'),('6252ca7e-c7b0-11f1-b9c3-66a69458c280','bank_branch','Torrington (07)'),('6252ebd0-c7b0-11f1-b9c3-66a69458c280','bank_transfer_instructions','Please transfer the order total directly to our corporate bank account and attach your reference slip or transaction ID.'),('779521c8-c546-11f1-9dc2-66a69458c280','ritual_video_url','/videos/ritual-video.mp4'),('8ab43c4a-c559-11f1-9dc2-66a69458c280','ritual_video_description','Watch the botanical curl transformation in action and explore real results shared across social media by our growing islandwide community.'),('8ab63630-c559-11f1-9dc2-66a69458c280','ritual_video_heading','The Ritual In Motion');
/*!40000 ALTER TABLE `store_settings` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-06 10:52:08
