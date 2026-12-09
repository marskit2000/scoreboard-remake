# Hostinger MySQL + PHP Setup Guide

## 1. Create a MySQL Database in Hostinger
1. Open **Hostinger hPanel** → **Websites** → **Manage** → **Databases → Management**.
2. Create a new MySQL database and user (save the **Database Name**, **Username**, and **Password**).

## 2. Create the Table
1. Next to your new database in hPanel, click **Enter phpMyAdmin**.
2. Click your database in the left sidebar, then open the **SQL** tab.
3. Paste the contents of `schema.sql` and click **Go**.

## 3. Add Your Database Credentials
Copy `api/config.example.php` to `api/config.php` (kept out of Git via `.gitignore`) and replace the placeholder values:
```php
return [
    'db_host' => 'localhost',
    'db_name' => 'u123456789_rummikub',
    'db_user' => 'u123456789_user',
    'db_pass' => 'your_db_password',
];
```

## 4. Upload to Hostinger
Upload these files and folder to your `public_html` directory (or a subfolder inside `public_html`, e.g., `public_html/rummikub/`):
- `index.html`
- `styles.css`
- `app.js`
- `api/records.php`
- `api/config.php`
- `api/.htaccess`

*(Do not upload `schema.sql` or `HOSTINGER_SETUP.md` to `public_html` — they are only for setup.)*

## Optional: Password-Protect Your Personal Scoreboard
In Hostinger hPanel → **Advanced → Password Protect Directories**, you can put a simple username/password on the folder so only you can view or record games.
