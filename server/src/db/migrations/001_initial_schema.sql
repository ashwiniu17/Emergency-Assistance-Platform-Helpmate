
-- Helpmate initial schema (MySQL 8 / MariaDB 10.6+).
-- Replaces the previous PostgreSQL tables.

CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  password_hash VARCHAR(100) NOT NULL,
  role ENUM('user','responder','admin') NOT NULL DEFAULT 'user',
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  profile_image VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  pincode VARCHAR(20) NULL,
  country VARCHAR(100) NULL,
  blood_group ENUM('A+','A-','B+','B-','AB+','AB-','O+','O-') NULL,
  medical_notes VARCHAR(500) NULL,
  share_location_default TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role_active (role, is_active),
  KEY idx_users_name (full_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE email_otps (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  code_hash CHAR(64) NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  consumed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_otps_user_created (user_id, created_at),
  CONSTRAINT fk_otps_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE emergency_contacts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  email VARCHAR(255) NULL,
  relation VARCHAR(50) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_contact_user_phone (user_id, phone),
  CONSTRAINT fk_contacts_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE emergency_requests (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  public_id CHAR(36) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  category ENUM('medical','accident','fire','crime','harassment','natural_disaster','missing_person','other') NOT NULL,
  severity ENUM('low','medium','high','critical') NOT NULL,
  priority_score TINYINT UNSIGNED NOT NULL,
  status ENUM('pending','acknowledged','assigned','in_progress','resolved','cancelled') NOT NULL DEFAULT 'pending',
  description VARCHAR(1000) NULL,
  latitude DECIMAL(9,6) NULL,
  longitude DECIMAL(9,6) NULL,
  location_accuracy_m INT UNSIGNED NULL,
  location_shared TINYINT(1) NOT NULL DEFAULT 0,
  assigned_responder_id BIGINT UNSIGNED NULL,
  cancel_reason VARCHAR(255) NULL,
  acknowledged_at DATETIME NULL,
  assigned_at DATETIME NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  -- A user may have at most one open request.
  active_user_id BIGINT UNSIGNED GENERATED ALWAYS AS (
    CASE
      WHEN status IN ('pending','acknowledged','assigned','in_progress')
      THEN user_id
      ELSE NULL
    END
  ) STORED,

  PRIMARY KEY (id),
  UNIQUE KEY uq_requests_public (public_id),
  UNIQUE KEY uq_requests_one_active_per_user (active_user_id),
  KEY idx_requests_queue (status, priority_score, created_at),
  KEY idx_requests_user (user_id, created_at),
  KEY idx_requests_responder (assigned_responder_id, status),
  KEY idx_requests_category (category),
CONSTRAINT fk_requests_user
    FOREIGN KEY (user_id) REFERENCES users(id),

CONSTRAINT fk_requests_responder
    FOREIGN KEY (assigned_responder_id) REFERENCES users(id)
    ON DELETE SET NULL,

  CONSTRAINT chk_requests_lat
    CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),

  CONSTRAINT chk_requests_lng
    CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180)

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE request_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  actor_type ENUM('user','responder','admin','contact','system') NOT NULL,
  event_type VARCHAR(40) NOT NULL,
  from_status VARCHAR(20) NULL,
  to_status VARCHAR(20) NULL,
  note VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_events_request (request_id, id),

  CONSTRAINT fk_events_request
    FOREIGN KEY (request_id) REFERENCES emergency_requests(id)
    ON DELETE CASCADE,

  CONSTRAINT fk_events_actor
    FOREIGN KEY (actor_user_id) REFERENCES users(id)
    ON DELETE SET NULL

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE request_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NOT NULL,
  sender_id BIGINT UNSIGNED NOT NULL,
  body VARCHAR(1000) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_messages_request (request_id, id),

  CONSTRAINT fk_messages_request
    FOREIGN KEY (request_id) REFERENCES emergency_requests(id)
    ON DELETE CASCADE,

  CONSTRAINT fk_messages_sender
    FOREIGN KEY (sender_id) REFERENCES users(id)
    ON DELETE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One row per emergency contact emailed for a request.
-- Records the actual delivery outcome and contact reply.

CREATE TABLE contact_notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  request_id BIGINT UNSIGNED NOT NULL,
  contact_id BIGINT UNSIGNED NULL,
  contact_name VARCHAR(100) NOT NULL,
  contact_email VARCHAR(255) NULL,
  token_hash CHAR(64) NOT NULL,
  delivery_status ENUM('pending','sent','failed','skipped') NOT NULL DEFAULT 'pending',
  delivery_error VARCHAR(255) NULL,
  sent_at DATETIME NULL,
  response ENUM('none','available','unavailable') NOT NULL DEFAULT 'none',
  responded_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cn_token (token_hash),
  KEY idx_cn_request (request_id),

  CONSTRAINT fk_cn_request
    FOREIGN KEY (request_id) REFERENCES emergency_requests(id)
    ON DELETE CASCADE,

  CONSTRAINT fk_cn_contact
    FOREIGN KEY (contact_id) REFERENCES emergency_contacts(id)
    ON DELETE SET NULL

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE notifications (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  request_id BIGINT UNSIGNED NULL,
  type VARCHAR(40) NOT NULL,
  title VARCHAR(150) NOT NULL,
  body VARCHAR(500) NULL,
  read_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_notif_user (user_id, read_at, id),

  CONSTRAINT fk_notif_user
    FOREIGN KEY (user_id) REFERENCES users(id)
    ON DELETE CASCADE,

  CONSTRAINT fk_notif_request
    FOREIGN KEY (request_id) REFERENCES emergency_requests(id)
    ON DELETE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
