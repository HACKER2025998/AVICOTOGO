-- Schéma de départ. Flyway l'applique une seule fois : pour changer la base ensuite,
-- ne modifiez pas ce fichier, ajoutez V2__nom.sql à côté.

-- Personnes et sécurité
-- Tous les comptes. expires_at ferme seul le compte d'un stagiaire ou d'un temporaire.
create table users(
  id bigserial primary key, email text not null unique, name text not null, phone text, country text not null default 'TG',
  role text not null check (role in ('ADMIN','DG','AGRONOMIST','ACCOUNTANT','DRIVER','CLIENT')),
  password_hash text, google_sub text unique, lang text not null default 'fr',
  contract text not null default 'CDI' check (contract in ('CDI','CDD','STAGE','TEMPORAIRE','CLIENT')),
  expires_at date, active boolean not null default true, demo boolean not null default false,
  address text, lat double precision, lng double precision, created_at timestamptz not null default now());
-- Codes de connexion en attente. Seule leur empreinte est gardée.
create table otp(
  id uuid primary key, email text not null, code_hash text not null, payload text, purpose text not null,
  attempts int not null default 0, expires_at timestamptz not null, created_at timestamptz not null default now());
create index on otp(email, created_at);
-- Appareils connectés. Seule l'empreinte du jeton est gardée.
create table sessions(
  id bigserial primary key, token_hash text not null unique, user_id bigint not null references users on delete cascade,
  ip text, agent text, created_at timestamptz not null default now(), last_seen timestamptz not null default now(), expires_at timestamptz not null);
-- Journal des actions : l'application y ajoute, mais ne modifie jamais.
create table audit(
  id bigserial primary key, at timestamptz not null default now(), user_id bigint, user_name text, role text,
  action text not null, target text, detail text);
create index on audit(at desc);
-- Réglages modifiables par l'administrateur (ferme, livraison, paiements).
create table settings(key text primary key, value text not null default '');
-- Photos des produits envoyées par l'administrateur.
create table files(id uuid primary key, mime text not null, data bytea not null, created_at timestamptz not null default now());

-- Élevage
-- Espèces élevées.
create table species(id bigserial primary key, name text not null unique, family text not null check (family in ('VOLAILLE','BETAIL')), icon text not null default 'paw');
-- Chambres et bâtiments, avec leurs limites de température et d'humidité.
create table rooms(
  id bigserial primary key, name text not null unique, species_id bigint references species, capacity int not null default 0 check (capacity>=0),
  temp_min numeric(4,1) not null default 18, temp_max numeric(4,1) not null default 32,
  hum_min numeric(4,1) not null default 40, hum_max numeric(4,1) not null default 80, lat double precision, lng double precision);
-- Lots d'animaux. count est l'effectif vivant, malades compris.
create table batches(
  id bigserial primary key, code text not null unique, species_id bigint not null references species, room_id bigint references rooms,
  arrived_on date not null default current_date, source text, initial_count int not null check (initial_count>=0),
  count int not null check (count>=0), sick int not null default 0 check (sick>=0), unit_cost bigint not null default 0 check (unit_cost>=0),
  active boolean not null default true, check (sick<=count));
-- Tout ce qui change un lot : arrivées, morts, maladies, ventes.
create table batch_events(
  id bigserial primary key, batch_id bigint not null references batches on delete cascade,
  kind text not null check (kind in ('ARRIVEE','NAISSANCE','MORT','MALADE','GUERI','SORTIE','VENTE','RETOUR','VACCIN')),
  qty int not null check (qty>0), note text, user_id bigint references users on delete set null, at timestamptz not null default now());
create index on batch_events(at);
-- Ramassages d'œufs.
create table egg_collections(
  id bigserial primary key, room_id bigint not null references rooms, collected_on date not null default current_date,
  good int not null check (good>=0), broken int not null default 0 check (broken>=0), item_id bigint,
  user_id bigint references users on delete set null, at timestamptz not null default now());

-- Stock
-- Articles en stock. qty ne peut pas devenir négatif.
create table items(
  id bigserial primary key, name text not null unique,
  category text not null check (category in ('ALIMENT','OEUF','RECOLTE','SANTE','INTRANT','MATERIEL')),
  unit text not null, qty numeric(14,2) not null default 0 check (qty>=0), min_qty numeric(14,2) not null default 0, unit_cost bigint not null default 0);
alter table egg_collections add foreign key (item_id) references items on delete set null;
-- Chaque entrée et sortie, avec ce qui reste après.
create table movements(
  id bigserial primary key, item_id bigint not null references items on delete cascade, direction text not null check (direction in ('IN','OUT')),
  qty numeric(14,2) not null check (qty>0), balance numeric(14,2) not null, reason text not null, ref text,
  user_id bigint references users on delete set null, at timestamptz not null default now());
create index on movements(at desc);

-- Cultures
-- Parcelles. Les mesures du sol sont notées de 0 à 100, 75 étant l'idéal.
create table parcels(
  id bigserial primary key, name text not null unique, crop text not null, area_ha numeric(7,2) not null check (area_ha>0),
  sown_on date, harvest_on date, stage text not null default 'PREPARATION' check (stage in ('PREPARATION','SEMIS','CROISSANCE','FLORAISON','MATURITE','RECOLTE')),
  n int not null default 60 check (n between 0 and 100), p int not null default 60 check (p between 0 and 100), k int not null default 60 check (k between 0 and 100),
  ph int not null default 60 check (ph between 0 and 100), om int not null default 60 check (om between 0 and 100), moisture int not null default 60 check (moisture between 0 and 100),
  lat double precision, lng double precision);
-- Actions et relevés sur les parcelles.
create table crop_events(
  id bigserial primary key, parcel_id bigint not null references parcels on delete cascade,
  kind text not null check (kind in ('SEMIS','ENGRAIS','TRAITEMENT','IRRIGATION','DESHERBAGE','OBSERVATION','RECOLTE')),
  score int check (score between 0 and 100), qty numeric(12,2), note text, user_id bigint references users on delete set null, at timestamptz not null default now());
-- Tâches du planning.
create table tasks(
  id bigserial primary key, title text not null, kind text not null default 'AUTRE' check (kind in ('ALIMENTATION','SOIN','NETTOYAGE','CULTURE','RECOLTE','AUTRE')),
  due_on date not null, due_time time, hours numeric(4,1) not null default 1 check (hours>0), done_at timestamptz,
  room_id bigint references rooms on delete set null, parcel_id bigint references parcels on delete set null, assignee_id bigint references users on delete set null);

-- Équipements : capteurs, caméras, drones, distributeurs
-- Appareils réels ou simulés. key_hash : empreinte de la clé qui identifie l'appareil.
create table devices(
  id bigserial primary key, name text not null unique, kind text not null check (kind in ('SENSOR','CAMERA','DRONE','FEEDER')),
  room_id bigint references rooms on delete set null, key_hash text unique, stream_path text unique, source_url text,
  simulated boolean not null default false, active boolean not null default true, state text not null default 'IDLE',
  last_seen timestamptz, battery numeric(5,1), lat double precision, lng double precision, alt numeric(6,1), speed numeric(6,1), flight_started timestamptz);
-- Mesures des capteurs, gardées 90 jours.
create table readings(
  id bigserial primary key, device_id bigint not null references devices on delete cascade, room_id bigint references rooms on delete cascade,
  temp numeric(4,1) not null, hum numeric(4,1), nh3 numeric(5,1), at timestamptz not null default now());
create index on readings(room_id, at desc);
-- Ordres en attente pour les drones et distributeurs.
create table device_commands(
  id bigserial primary key, device_id bigint not null references devices on delete cascade, command text not null, payload text,
  user_id bigint references users on delete set null, created_at timestamptz not null default now(), taken_at timestamptz);
-- Alertes. L'index plus bas interdit deux alertes ouvertes pour le même problème.
create table alerts(
  id bigserial primary key, key text not null, level text not null check (level in ('WARNING','CRITICAL')), title text not null, detail text not null,
  room_id bigint references rooms on delete cascade, at timestamptz not null default now(), resolved_at timestamptz, resolved_by bigint references users on delete set null);
create unique index alerts_open on alerts(key) where resolved_at is null;
-- Repas programmés.
create table feed_plans(
  id bigserial primary key, room_id bigint not null references rooms on delete cascade, item_id bigint not null references items,
  at_time time not null, qty numeric(10,2) not null check (qty>0), automatic boolean not null default true, active boolean not null default true, last_run date);
-- Repas servis, ou manqués faute de stock.
create table feed_runs(
  id bigserial primary key, plan_id bigint references feed_plans on delete set null, room_id bigint not null references rooms on delete cascade,
  item_id bigint not null references items on delete cascade, qty numeric(10,2) not null, status text not null check (status in ('SERVI','ENVOYE','STOCK_VIDE')),
  automatic boolean not null, user_id bigint references users on delete set null, at timestamptz not null default now());

-- Boutique et livraison
-- Produits en vente, reliés à un article du stock ou à une espèce.
create table products(
  id bigserial primary key, name text not null unique, description text not null default '', category text not null check (category in ('OEUFS','VOLAILLE','BETAIL','CULTURES')),
  unit text not null, price bigint not null check (price>0), item_id bigint references items on delete set null, species_id bigint references species on delete set null,
  per_unit numeric(10,2) not null default 1 check (per_unit>0), photo text, active boolean not null default true, sort int not null default 100);
-- Commandes en ligne. pin : le code que le client donne au livreur.
create table orders(
  id bigserial primary key, code text not null unique, user_id bigint not null references users,
  status text not null default 'NOUVELLE' check (status in ('NOUVELLE','PRETE','PRISE','EN_ROUTE','LIVREE','ANNULEE')),
  payment_method text not null check (payment_method in ('MOBILE','VIREMENT','LIVRAISON')), payment_status text not null default 'ATTENTE' check (payment_status in ('ATTENTE','DECLARE','PAYE','REMBOURSER','REMBOURSE')),
  payment_ref text, subtotal bigint not null, fee bigint not null, total bigint not null, distance_km numeric(6,1),
  name text not null, phone text not null, address text not null, lat double precision not null, lng double precision not null, note text,
  pin text not null, pin_attempts int not null default 0, driver_id bigint references users on delete set null, driver_lat double precision, driver_lng double precision, driver_at timestamptz,
  created_at timestamptz not null default now(), ready_at timestamptz, taken_at timestamptz, picked_at timestamptz, delivered_at timestamptz, cancelled_at timestamptz);
-- Contenu des commandes, au prix du jour de l'achat.
create table order_lines(id bigserial primary key, order_id bigint not null references orders on delete cascade, product_id bigint references products on delete set null, name text not null, unit text not null, qty int not null check (qty>0), price bigint not null);

-- Caisse et comptabilité
-- Ventes à la caisse, avec un numéro de reçu.
create table sales(
  id bigserial primary key, receipt_no text not null unique, customer text, phone text, method text not null check (method in ('ESPECES','MOBILE','VIREMENT')),
  total bigint not null, given bigint, order_id bigint references orders on delete set null, user_id bigint references users on delete set null, user_name text, at timestamptz not null default now());
-- Contenu des ventes.
create table sale_lines(id bigserial primary key, sale_id bigint not null references sales on delete cascade, product_id bigint references products on delete set null, name text not null, unit text not null, qty int not null check (qty>0), price bigint not null);
-- Journal comptable : chaque entrée ou sortie d'argent. Tous les totaux en viennent.
create table ledger(
  id bigserial primary key, direction text not null check (direction in ('IN','OUT')), category text not null, label text not null, amount bigint not null check (amount>0),
  method text not null default 'ESPECES', ref text, user_id bigint references users on delete set null, at timestamptz not null default now());
create index on ledger(at);
-- Budget prévu par mois et par catégorie.
create table budgets(id bigserial primary key, month date not null, category text not null, amount bigint not null check (amount>=0), unique(month, category));
create sequence receipt_seq; create sequence order_seq;

insert into species(name,family,icon) values ('Poules','VOLAILLE','hen'),('Coqs','VOLAILLE','rooster'),('Cailles','VOLAILLE','quail'),('Lapins','BETAIL','rabbit'),('Moutons','BETAIL','sheep'),('Porcs','BETAIL','pig');
insert into settings(key,value) values
 ('farm_name','AVICOTOGO'),('farm_phone',''),('farm_email',''),('farm_address','Lomé, Togo'),('farm_lat','6.2560'),('farm_lng','1.1870'),
 ('delivery_base','500'),('delivery_per_km','150'),('delivery_max_km','60'),
 ('mobile_yas',''),('mobile_moov',''),('bank_name',''),('bank_holder',''),('bank_iban','');
