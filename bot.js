// ============================================
// SCRIPTVAULT BOT - LOCAL TABLET VERSION
// Uses SQLite (stores data on tablet storage)
// ============================================

// Tablet Optimization - Add this at VERY TOP
process.env.NODE_OPTIONS = '--max-old-space-size=256';

// Keep-alive for tablet
setInterval(() => {
    console.log('🤖 Bot alive:', new Date().toLocaleTimeString());
}, 300000); // Every 5 minutes

console.log("✅ ScriptVault Bot Starting (Local Tablet Version)...");
require("dotenv").config();
const { Client, GatewayIntentBits, EmbedBuilder } = require("discord.js");
const sqlite3 = require('sqlite3').verbose();
const fs = require('fs').promises;
const path = require('path');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.DirectMessages,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.MessageContent
    ]
});

// Configuration
const CONFIG = {
    BOT_NAME: process.env.BOT_NAME || "ScriptVault Generator",
    BOT_COLOR: parseInt(process.env.BOT_COLOR || "5865F2", 16),
    BOT_FOOTER: process.env.BOT_FOOTER || "Powered by ScriptVault",
    
    // Daily limits based on roles
    DAILY_LIMITS: {
        "Owner": parseInt(process.env.LIMIT_OWNER) || 999,
        "Admin": parseInt(process.env.LIMIT_ADMIN) || 999,
        "Mod": parseInt(process.env.LIMIT_MOD) || 5,
        "Paid": parseInt(process.env.LIMIT_PAID) || 3,
        "Verified": parseInt(process.env.LIMIT_VERIFIED) || 1,
        "Server Booster": parseInt(process.env.LIMIT_BOOSTER) || 2,
        "default": parseInt(process.env.LIMIT_DEFAULT) || 1
    },
    
    // Role names (must match your Discord server)
    ROLES: {
        OWNER: process.env.ROLE_OWNER || "Owner",
        ADMIN: process.env.ROLE_ADMIN || "Admin",
        MOD: process.env.ROLE_MOD || "Mod",
        PAID: process.env.ROLE_PAID || "Paid",
        VERIFIED: process.env.ROLE_VERIFIED || "Verified",
        BOOSTER: process.env.ROLE_BOOSTER || "Server Booster"
    },
    
    // Storage path on tablet
    DATA_PATH: process.env.DATA_PATH || "./data"
};

// SQLite Database
let db;

// Initialize database
async function initDatabase() {
    try {
        // Create data directory if it doesn't exist
        await fs.mkdir(CONFIG.DATA_PATH, { recursive: true });
        
        // Open database
        const dbPath = path.join(CONFIG.DATA_PATH, 'accounts.db');
        db = new sqlite3.Database(dbPath, (err) => {
            if (err) {
                console.error('❌ Database error:', err.message);
            } else {
                console.log('✅ Connected to local SQLite database');
            }
        });
        
        // Create tables
        await createTables();
        
        // Initialize default categories
        await initDefaultCategories();
        
        return true;
    } catch (err) {
        console.error('❌ Database init error:', err);
        return false;
    }
}

// Create tables
function createTables() {
    return new Promise((resolve, reject) => {
        // Accounts table
        db.run(`CREATE TABLE IF NOT EXISTS accounts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            category TEXT NOT NULL,
            credentials TEXT NOT NULL,
            tier TEXT NOT NULL,
            used INTEGER DEFAULT 0,
            uploaded_by TEXT,
            uploaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            claimed_by TEXT,
            claimed_at DATETIME
        )`);
        
        // Categories table
        db.run(`CREATE TABLE IF NOT EXISTS categories (
            name TEXT PRIMARY KEY,
            free_count INTEGER DEFAULT 0,
            premium_count INTEGER DEFAULT 0,
            restricted INTEGER DEFAULT 0
        )`);
        
        // User stats table
        db.run(`CREATE TABLE IF NOT EXISTS user_stats (
            user_id TEXT NOT NULL,
            date TEXT NOT NULL,
            count INTEGER DEFAULT 0,
            PRIMARY KEY (user_id, date)
        )`);
        
        // Logs table
        db.run(`CREATE TABLE IF NOT EXISTS logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            action TEXT NOT NULL,
            user_id TEXT,
            details TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);
        
        console.log('✅ Database tables created/verified');
        resolve();
    });
}

// Initialize default categories
async function initDefaultCategories() {
    const defaultCategories = [
        { name: 'crunchyroll', free_count: 0, premium_count: 0, restricted: 0 },
        { name: 'netflix', free_count: 0, premium_count: 0, restricted: 1 },
        { name: 'spotify', free_count: 0, premium_count: 0, restricted: 0 },
        { name: 'test', free_count: 0, premium_count: 0, restricted: 0 }
    ];
    
    for (const cat of defaultCategories) {
        await runQuery(
            'INSERT OR IGNORE INTO categories (name, free_count, premium_count, restricted) VALUES (?, ?, ?, ?)',
            [cat.name, cat.free_count, cat.premium_count, cat.restricted]
        );
    }
    
    // Add test account if none exist
    const accountCount = await runQuery('SELECT COUNT(*) as count FROM accounts');
    if (accountCount[0].count === 0) {
        await runQuery(
            'INSERT INTO accounts (category, credentials, tier, used) VALUES (?, ?, ?, ?)',
            ['test', 'test@mail.com:pass123', 'free', 0]
        );
        console.log('✅ Test account added');
    }
}

// Helper function to run SQL queries
function runQuery(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) {
                reject(err);
            } else {
                resolve(rows);
            }
        });
    });
}

// Helper function to run SQL (insert/update/delete)
function runCommand(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function(err) {
            if (err) {
                reject(err);
            } else {
                resolve({ changes: this.changes, lastID: this.lastID });
            }
        });
    });
}

// Get user's highest role
function getUserRole(member) {
    const roles = member.roles.cache;
    
    if (roles.some(r => r.name === CONFIG.ROLES.OWNER)) return CONFIG.ROLES.OWNER;
    if (roles.some(r => r.name === CONFIG.ROLES.ADMIN)) return CONFIG.ROLES.ADMIN;
    if (roles.some(r => r.name === CONFIG.ROLES.MOD)) return CONFIG.ROLES.MOD;
    if (roles.some(r => r.name === CONFIG.ROLES.PAID)) return CONFIG.ROLES.PAID;
    if (roles.some(r => r.name === CONFIG.ROLES.VERIFIED)) return CONFIG.ROLES.VERIFIED;
    if (roles.some(r => r.name === CONFIG.ROLES.BOOSTER)) return CONFIG.ROLES.BOOSTER;
    
    return "default";
}

// Check daily limit
async function checkDailyLimit(userId, member) {
    try {
        const today = new Date().toISOString().split('T')[0];
        const userRole = getUserRole(member);
        const dailyLimit = CONFIG.DAILY_LIMITS[userRole] || CONFIG.DAILY_LIMITS.default;
        
        const userStat = await runQuery(
            'SELECT count FROM user_stats WHERE user_id = ? AND date = ?',
            [userId, today]
        );
        
        const usedToday = userStat.length > 0 ? userStat[0].count : 0;
        
        return {
            canGenerate: usedToday < dailyLimit,
            usedToday: usedToday,
            dailyLimit: dailyLimit,
            remaining: dailyLimit - usedToday,
            role: userRole
        };
    } catch (err) {
        console.error("Error checking daily limit:", err);
        return { canGenerate: true, usedToday: 0, dailyLimit: 999, remaining: 999, role: "default" };
    }
}

// Update user stats
async function updateUserStats(userId) {
    try {
        const today = new Date().toISOString().split('T')[0];
        
        await runCommand(
            'INSERT INTO user_stats (user_id, date, count) VALUES (?, ?, 1) ' +
            'ON CONFLICT(user_id, date) DO UPDATE SET count = count + 1',
            [userId, today]
        );
    } catch (err) {
        console.error("Error updating user stats:", err);
    }
}

// Update stock counts
async function updateStockCounts() {
    try {
        const categories = await runQuery('SELECT name FROM categories');
        
        for (const cat of categories) {
            const freeCount = await runQuery(
                'SELECT COUNT(*) as count FROM accounts WHERE category = ? AND tier = ? AND used = 0',
                [cat.name, 'free']
            );
            
            const premiumCount = await runQuery(
                'SELECT COUNT(*) as count FROM accounts WHERE category = ? AND tier = ? AND used = 0',
                [cat.name, 'premium']
            );
            
            await runCommand(
                'UPDATE categories SET free_count = ?, premium_count = ? WHERE name = ?',
                [freeCount[0].count, premiumCount[0].count, cat.name]
            );
        }
    } catch (err) {
        console.error("Error updating stock:", err);
    }
}

// Parse accounts from text
function parseAccounts(text) {
    return text.split(/[\n,]/)
        .map(cred => cred.trim())
        .filter(cred => cred.includes(":") && cred.length > 3);
}

// Backup database (auto-backup)
async function backupDatabase() {
    try {
        const backupPath = path.join(CONFIG.DATA_PATH, 'backups');
        await fs.mkdir(backupPath, { recursive: true });
        
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const source = path.join(CONFIG.DATA_PATH, 'accounts.db');
        const dest = path.join(backupPath, `accounts-backup-${timestamp}.db`);
        
        await fs.copyFile(source, dest);
        console.log(`✅ Database backed up to: ${dest}`);
    } catch (err) {
        console.error('Backup error:', err);
    }
}

// Schedule automatic backups (every 24 hours)
setInterval(backupDatabase, 24 * 60 * 60 * 1000);

client.once("ready", async () => {
    console.log(`✅ ${client.user.tag} Online!`);
    console.log("📌 Commands: !help, !gen, !upload, !stock, !clean, !mystats, !backup, !stats");
    console.log(`🎨 Brand: ${CONFIG.BOT_NAME}`);
    console.log(`💾 Data stored at: ${CONFIG.DATA_PATH}`);
    
    client.user.setActivity("!help | ScriptVault");
    
    await initDatabase();
    await updateStockCounts();
    
    // Initial backup
    await backupDatabase();
});

client.on("messageCreate", async (message) => {
    if (message.author.bot || !message.content.startsWith("!")) return;
    
    const args = message.content.slice(1).split(/ +/);
    const cmd = args.shift().toLowerCase();
    
    // Create base embed
    const createEmbed = (title, description, color = CONFIG.BOT_COLOR) => {
        return new EmbedBuilder()
            .setTitle(title)
            .setDescription(description)
            .setColor(color)
            .setFooter({ text: CONFIG.BOT_FOOTER })
            .setTimestamp();
    };
    
    if (cmd === "help") {
        const embed = createEmbed(
            `🤖 ${CONFIG.BOT_NAME} (Local Tablet Version)`,
            "Premium Account Generator with LOCAL Storage\n💾 Data stored on tablet - No internet database needed!"
        );
        
        embed.addFields([
            { name: "📥 Generate Account", value: "`!gen [category]`\nGet account in DMs", inline: true },
            { name: "📤 Upload Accounts", value: "`!upload category tier accounts`", inline: true },
            { name: "📊 Check Stock", value: "`!stock`", inline: true },
            { name: "🧹 Clean Database", value: "`!clean` - Remove used accounts", inline: true },
            { name: "📈 Your Stats", value: "`!mystats` - Check your usage", inline: true },
            { name: "💾 Backup", value: "`!backup` - Manual backup", inline: true }
        ]);
        
        embed.addFields([
            { 
                name: "Daily Limits", 
                value: `Owner: ${CONFIG.DAILY_LIMITS.Owner}\nAdmin: ${CONFIG.DAILY_LIMITS.Admin}\nMod: ${CONFIG.DAILY_LIMITS.Mod}\nPaid: ${CONFIG.DAILY_LIMITS.Paid}\nVerified: ${CONFIG.DAILY_LIMITS.Verified}\nBooster: ${CONFIG.DAILY_LIMITS["Server Booster"]}\nDefault: ${CONFIG.DAILY_LIMITS.default}`, 
                inline: false 
            }
        ]);
        
        message.reply({ embeds: [embed] });
    }
    
    else if (cmd === "gen") {
        if (!args[0]) {
            return message.reply("Usage: `!gen [category]`\nExample: `!gen test`");
        }
        
        const category = args[0].toLowerCase();
        
        try {
            // Check daily limit
            const member = await message.guild.members.fetch(message.author.id).catch(() => null);
            if (!member) {
                return message.reply("❌ Cannot fetch your member information!");
            }
            
            const limitCheck = await checkDailyLimit(message.author.id, member);
            
            if (!limitCheck.canGenerate) {
                const embed = createEmbed(
                    "❌ Daily Limit Reached",
                    `You have used ${limitCheck.usedToday}/${limitCheck.dailyLimit} accounts today.\n\n**Your Role:** ${limitCheck.role}\n**Reset:** Midnight UTC`,
                    0xFF0000
                );
                return message.reply({ embeds: [embed] });
            }
            
            // Check if category exists and is restricted
            const categoryInfo = await runQuery(
                'SELECT * FROM categories WHERE name = ?',
                [category]
            );
            
            if (categoryInfo.length === 0) {
                return message.reply(`❌ Category "${category}" doesn't exist! Use !stock to see available categories.`);
            }
            
            const cat = categoryInfo[0];
            
            if (cat.restricted === 1) {
                const hasAccess = member.roles.cache.some(r => 
                    r.name === CONFIG.ROLES.PAID || 
                    r.name === CONFIG.ROLES.ADMIN || 
                    r.name === CONFIG.ROLES.OWNER
                );
                
                if (!hasAccess) {
                    return message.reply("❌ This category is restricted to paid members!");
                }
            }
            
            // Find and claim an account
            const account = await runQuery(
                'SELECT * FROM accounts WHERE category = ? AND used = 0 LIMIT 1',
                [category]
            );
            
            if (account.length === 0) {
                return message.reply(`❌ No ${category} accounts available in stock!`);
            }
            
            const acc = account[0];
            
            // Mark as used
            await runCommand(
                'UPDATE accounts SET used = 1, claimed_by = ?, claimed_at = CURRENT_TIMESTAMP WHERE id = ?',
                [message.author.id, acc.id]
            );
            
            // Update stats and stock
            await updateUserStats(message.author.id);
            await updateStockCounts();
            
            // Send account via DM
            try {
                const accountEmbed = createEmbed(
                    `🔓 ${category.toUpperCase()} Account`,
                    `**Tier:** ${acc.tier}\n**Category:** ${category}\n\n**Credentials:**`
                );
                
                accountEmbed.addFields([
                    { name: "📧 Account", value: `\`\`\`${acc.credentials}\`\`\`` },
                    { name: "⚠️ Important", value: "This account has been removed from stock." }
                ]);
                
                await message.author.send({ embeds: [accountEmbed] });
                
                // Success message in channel
                const successEmbed = createEmbed(
                    "✅ Account Generated",
                    `Check your DMs for the ${category} account!\n\n**Your Stats Today:**\nUsed: ${limitCheck.usedToday + 1}/${limitCheck.dailyLimit}\nRemaining: ${limitCheck.remaining - 1}`
                );
                
                message.reply({ embeds: [successEmbed] });
                
            } catch (dmError) {
                // If DM fails, return account to stock
                await runCommand(
                    'UPDATE accounts SET used = 0, claimed_by = NULL, claimed_at = NULL WHERE id = ?',
                    [acc.id]
                );
                await updateStockCounts();
                
                message.reply("❌ Please enable DMs to receive accounts!");
            }
        } catch (err) {
            console.error("Gen error:", err);
            message.reply("❌ An error occurred while generating account!");
        }
    }
    
    else if (cmd === "upload") {
        // Check if user has permission to upload
        const member = await message.guild.members.fetch(message.author.id).catch(() => null);
        if (!member) {
            return message.reply("❌ Cannot fetch your member information!");
        }
        
        const hasPermission = member.roles.cache.some(r => 
            r.name === CONFIG.ROLES.ADMIN || 
            r.name === CONFIG.ROLES.MOD || 
            r.name === CONFIG.ROLES.OWNER
        );
        
        if (!hasPermission) {
            return message.reply("❌ You don't have permission to upload accounts!");
        }
        
        if (args.length < 3) {
            return message.reply("Usage: `!upload category tier accounts`\nExample: `!upload netflix premium user:pass,user2:pass2`");
        }
        
        const [category, tier, ...accs] = args;
        const accountsText = accs.join(" ");
        const accounts = parseAccounts(accountsText);
        
        if (accounts.length === 0) {
            return message.reply("❌ No valid accounts found! Format: `user:pass`");
        }
        
        try {
            let added = 0;
            for (const cred of accounts) {
                await runCommand(
                    'INSERT INTO accounts (category, credentials, tier, used, uploaded_by) VALUES (?, ?, ?, 0, ?)',
                    [category.toLowerCase(), cred, tier.toLowerCase(), message.author.id]
                );
                added++;
            }
            
            // Update or create category
            await runCommand(
                'INSERT OR IGNORE INTO categories (name, restricted) VALUES (?, ?)',
                [category.toLowerCase(), tier === 'premium' ? 1 : 0]
            );
            
            await updateStockCounts();
            
            const embed = createEmbed(
                "✅ Accounts Uploaded",
                `Successfully added **${added}** ${tier} accounts to **${category}**\n📁 Stored locally on tablet`
            );
            
            message.reply({ embeds: [embed] });
        } catch (err) {
            console.error("Upload error:", err);
            message.reply("❌ Error uploading accounts!");
        }
    }
    
    else if (cmd === "stock") {
        try {
            const categories = await runQuery(
                'SELECT name, free_count, premium_count, restricted FROM categories ORDER BY name'
            );
            
            const embed = createEmbed(
                "📊 ScriptVault Stock (Local Storage)",
                "Accounts stored on tablet storage"
            );
            
            const fields = [];
            
            categories.forEach(cat => {
                const total = (cat.free_count || 0) + (cat.premium_count || 0);
                if (total > 0) {
                    const icon = cat.restricted === 1 ? "🔒" : "🔓";
                    fields.push({
                        name: `${icon} ${cat.name.toUpperCase()}`,
                        value: `Free: ${cat.free_count || 0}\nPremium: ${cat.premium_count || 0}\nTotal: ${total}`,
                        inline: true
                    });
                }
            });
            
            if (fields.length === 0) {
                embed.setDescription("❌ No accounts available in stock!");
            } else {
                embed.addFields(fields);
            }
            
            // Add storage info
            embed.addFields([
                {
                    name: "💾 Storage Info",
                    value: `Location: ${CONFIG.DATA_PATH}\nAuto-backup: Every 24 hours`,
                    inline: false
                }
            ]);
            
            message.reply({ embeds: [embed] });
        } catch (err) {
            console.error("Stock error:", err);
            message.reply("❌ Error fetching stock!");
        }
    }
    
    else if (cmd === "mystats") {
        try {
            const member = await message.guild.members.fetch(message.author.id).catch(() => null);
            if (!member) {
                return message.reply("❌ Cannot fetch your member information!");
            }
            
            const limitCheck = await checkDailyLimit(message.author.id, member);
            const userRole = getUserRole(member);
            
            const embed = createEmbed(
                "📈 Your Statistics",
                `**Role:** ${userRole}\n**Daily Limit:** ${limitCheck.dailyLimit} accounts`
            );
            
            embed.addFields([
                {
                    name: "📊 Today's Usage",
                    value: `Generated: ${limitCheck.usedToday}\nRemaining: ${limitCheck.remaining}`,
                    inline: true
                },
                {
                    name: "🎯 Next Reset",
                    value: "Midnight UTC (server time)",
                    inline: true
                }
            ]);
            
            // Add progress bar
            const progress = Math.min((limitCheck.usedToday / limitCheck.dailyLimit) * 100, 100);
            const filled = Math.round(progress / 10);
            const empty = 10 - filled;
            const progressBar = '█'.repeat(filled) + '░'.repeat(empty);
            
            embed.addFields([
                {
                    name: "📈 Progress",
                    value: `${progressBar}\n${limitCheck.usedToday}/${limitCheck.dailyLimit} (${progress.toFixed(0)}%)`
                }
            ]);
            
            message.reply({ embeds: [embed] });
        } catch (err) {
            console.error("Mystats error:", err);
            message.reply("❌ Error fetching your statistics!");
        }
    }
    
    else if (cmd === "clean") {
        // Only admins can clean
        const member = await message.guild.members.fetch(message.author.id).catch(() => null);
        if (!member) {
            return message.reply("❌ Cannot fetch your member information!");
        }
        
        const hasPermission = member.roles.cache.some(r => 
            r.name === CONFIG.ROLES.ADMIN || 
            r.name === CONFIG.ROLES.OWNER
        );
        
        if (!hasPermission) {
            return message.reply("❌ Only admins can clean the database!");
        }
        
        try {
            const result = await runCommand('DELETE FROM accounts WHERE used = 1');
            await updateStockCounts();
            
            const embed = createEmbed(
                "🧹 Database Cleaned",
                `Permanently removed **${result.changes}** used accounts\n💾 Storage freed on tablet`
            );
            
            message.reply({ embeds: [embed] });
        } catch (err) {
            console.error("Clean error:", err);
            message.reply("❌ Error cleaning database!");
        }
    }
    
    else if (cmd === "backup") {
        // Only admins can backup
        const member = await message.guild.members.fetch(message.author.id).catch(() => null);
        if (!member) {
            return message.reply("❌ Cannot fetch your member information!");
        }
        
        const hasPermission = member.roles.cache.some(r => 
            r.name === CONFIG.ROLES.ADMIN || 
            r.name === CONFIG.ROLES.OWNER
        );
        
        if (!hasPermission) {
            return message.reply("❌ Only admins can backup!");
        }
        
        try {
            await backupDatabase();
            const backupPath = path.join(CONFIG.DATA_PATH, 'backups');
            
            const embed = createEmbed(
                "💾 Manual Backup Created",
                `Backup saved to: \`${backupPath}\`\nNext auto-backup in 24 hours`
            );
            
            message.reply({ embeds: [embed] });
        } catch (err) {
            console.error("Backup error:", err);
            message.reply("❌ Error creating backup!");
        }
    }
    
    else if (cmd === "stats") {
        try {
            const totalAccounts = await runQuery('SELECT COUNT(*) as count FROM accounts');
            const usedAccounts = await runQuery('SELECT COUNT(*) as count FROM accounts WHERE used = 1');
            const availableAccounts = totalAccounts[0].count - usedAccounts[0].count;
            const categories = await runQuery('SELECT COUNT(*) as count FROM categories');
            
            // Get storage info
            const dbPath = path.join(CONFIG.DATA_PATH, 'accounts.db');
            let dbSize = 'N/A';
            try {
                const stats = await fs.stat(dbPath);
                dbSize = (stats.size / (1024 * 1024)).toFixed(2) + ' MB';
            } catch (e) {}
            
            const embed = createEmbed(
                "📊 Bot Statistics (Local Storage)",
                `💾 Data stored on tablet`
            );
            
            embed.addFields([
                { name: "Total Accounts", value: totalAccounts[0].count.toString(), inline: true },
                { name: "Available", value: availableAccounts.toString(), inline: true },
                { name: "Used", value: usedAccounts[0].count.toString(), inline: true },
                { name: "Categories", value: categories[0].count.toString(), inline: true },
                { name: "Database Size", value: dbSize, inline: true },
                { name: "Storage Path", value: CONFIG.DATA_PATH, inline: false }
            ]);
            
            message.reply({ embeds: [embed] });
        } catch (err) {
            console.error("Stats error:", err);
            message.reply("❌ Error fetching statistics!");
        }
    }
});

// Handle shutdown
process.on('SIGINT', async () => {
    console.log('\nShutting down...');
    if (db) {
        db.close();
    }
    process.exit(0);
});

client.login(process.env.DISCORD_TOKEN)
    .then(() => console.log("✅ Bot login successful"))
    .catch(err => console.log("❌ Login error:", err.message));
