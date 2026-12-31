-- Données de démonstration : noms, chiffres et prix inventés.
select setseed(0.42);
insert into users(email,name,phone,country,role,contract,expires_at,demo,address,lat,lng) values
 ('admin@demo.avicotogo','Kossi (informaticien)','+228 00 00 00 01','TG','ADMIN','CDI',null,true,null,null,null),
 ('dg@demo.avicotogo','Afi (DG)','+228 00 00 00 02','TG','DG','CDI',null,true,null,null,null),
 ('agronome@demo.avicotogo','Yao (agronome)','+228 00 00 00 03','TG','AGRONOMIST','CDI',null,true,null,null,null),
 ('comptable@demo.avicotogo','Essi (comptable)','+228 00 00 00 04','TG','ACCOUNTANT','CDI',null,true,null,null,null),
 ('livreur@demo.avicotogo','Komlan (livreur)','+228 00 00 00 05','TG','DRIVER','CDD',current_date+180,true,null,null,null),
 ('stagiaire@demo.avicotogo','Dela (stagiaire)','+228 00 00 00 06','TG','AGRONOMIST','STAGE',current_date+60,true,null,null,null),
 ('client@demo.avicotogo','Ama (cliente)','+228 00 00 00 07','TG','CLIENT','CLIENT',null,true,'Bè Kpota, près du marché',6.1590,1.2520);
insert into rooms(name,species_id,capacity,temp_min,temp_max,hum_min,hum_max,lat,lng) values
 ('Poulailler A',1,1500,18,30,40,80,6.2562,1.1868),('Poulailler B',1,1500,18,30,40,80,6.2563,1.1872),('Coqs',2,200,18,32,40,80,6.2561,1.1875),
 ('Cailles',3,900,20,30,40,78,6.2559,1.1867),('Clapier',4,160,15,28,40,78,6.2558,1.1871),('Bergerie',5,80,15,33,35,80,6.2557,1.1874),('Porcherie',6,70,16,30,40,82,6.2556,1.1877);
insert into batches(code,species_id,room_id,arrived_on,source,initial_count,count,sick,unit_cost) values
 ('PO-26-01',1,1,current_date-240,'Couvoir local',1300,1264,9,2800),('PO-26-02',1,2,current_date-150,'Couvoir local',1200,1181,0,2900),('CO-26-01',2,3,current_date-170,'Couvoir local',120,117,1,2500),
 ('CA-26-01',3,4,current_date-90,'Élevage voisin',800,772,14,700),('LA-26-01',4,5,current_date-200,'Reproduction',96,134,3,4000),('MO-25-02',5,6,current_date-400,'Marché de bétail',42,51,0,45000),('PC-26-01',6,7,current_date-210,'Élevage voisin',38,46,2,40000);
insert into batch_events(batch_id,kind,qty,note,user_id,at) select id,'ARRIVEE',initial_count,source,3,arrived_on+time '08:30' from batches;
insert into batch_events(batch_id,kind,qty,note,user_id,at) select 1+(d%7),'MORT',1+floor(random()*2)::int,null,3,now()-make_interval(days=>d,hours=>3) from generate_series(1,29,2) d;
insert into batch_events(batch_id,kind,qty,note,user_id,at) values (5,'NAISSANCE',11,'Deux portées',3,now()-interval '6 days'),(7,'NAISSANCE',8,'Une portée',3,now()-interval '11 days'),(1,'MALADE',9,'Toux légère, isolées',3,now()-interval '1 day'),(4,'MALADE',14,'Plumage terne',6,now()-interval '2 days'),(2,'VACCIN',1181,'Rappel Newcastle',3,now()-interval '9 days');
insert into items(name,category,unit,qty,min_qty,unit_cost) values
 ('Œufs de poule','OEUF','œuf',0,600,60),('Œufs de caille','OEUF','œuf',0,300,25),
 ('Aliment pondeuse','ALIMENT','kg',2450,500,310),('Aliment caille','ALIMENT','kg',210,150,340),('Granulés lapin','ALIMENT','kg',260,80,290),('Foin et tourteaux','ALIMENT','kg',900,250,120),('Aliment porc','ALIMENT','kg',95,200,270),
 ('Maïs grain','RECOLTE','kg',3200,500,200),('Soja grain','RECOLTE','kg',1450,300,380),('Mil grain','RECOLTE','kg',780,200,260),
 ('Vaccin Newcastle','SANTE','dose',2400,1000,35),('Vitamines','SANTE','litre',18,5,6500),('Engrais NPK','INTRANT','kg',650,200,420),('Alvéoles 30 œufs','MATERIEL','pièce',820,300,75);
insert into egg_collections(room_id,collected_on,good,broken,item_id,user_id,at)
 select r,current_date-d,case r when 1 then 1040 when 2 then 880 else 560 end+floor(random()*90-45)::int,4+floor(random()*16)::int,case when r=4 then 2 else 1 end,3,(current_date-d)+time '07:20' from generate_series(0,29) d,unnest(array[1,2,4]) r;
update items set qty=7860 where id=1; update items set qty=2140 where id=2;
insert into movements(item_id,direction,qty,balance,reason,ref,user_id,at) values
 (1,'IN',1900,7860,'Ramassage',null,3,now()-interval '3 hours'),(2,'IN',560,2140,'Ramassage',null,3,now()-interval '3 hours'),(3,'OUT',140,2450,'Alimentation',null,null,now()-interval '5 hours'),(7,'OUT',45,95,'Alimentation',null,null,now()-interval '5 hours'),(3,'IN',1000,2590,'Livraison fournisseur',null,4,now()-interval '1 day');
insert into parcels(name,crop,area_ha,sown_on,harvest_on,stage,n,p,k,ph,om,moisture,lat,lng) values
 ('Parcelle Nord','Maïs',3.5,current_date-62,current_date+45,'FLORAISON',72,61,83,70,58,66,6.2578,1.1862),('Parcelle Est','Soja',2.2,current_date-48,current_date+60,'CROISSANCE',64,78,70,74,62,71,6.2580,1.1874),('Parcelle Ouest','Mil',1.8,current_date-90,current_date+12,'MATURITE',55,52,66,68,49,38,6.2575,1.1855);
insert into crop_events(parcel_id,kind,score,note,user_id,at) select 1+(d%3),'OBSERVATION',greatest(38,least(96,(84-(d%3)*9+sin(d/3.0)*12+random()*8)::int)),null,3,now()-make_interval(days=>d) from generate_series(0,44) d;
insert into crop_events(parcel_id,kind,qty,note,user_id,at) values (1,'ENGRAIS',120,'NPK en couverture',3,now()-interval '20 days'),(2,'DESHERBAGE',null,'Passage manuel',6,now()-interval '8 days'),(3,'IRRIGATION',null,'Goutte à goutte, 2 h',3,now()-interval '4 days');
insert into tasks(title,kind,due_on,due_time,hours,done_at,room_id,parcel_id,assignee_id)
 select x.t,x.k,date_trunc('week',current_date)::date+x.d,x.h::time,x.n,case when date_trunc('week',current_date)::date+x.d<current_date then now() end,x.r,x.p,3 from (values
 ('Ramasser les œufs','RECOLTE',0,'07:00',2.0,1,null::int),('Nettoyer les abreuvoirs','NETTOYAGE',0,'09:30',2.5,2,null),('Contrôle des cailles malades','SOIN',1,'08:00',1.5,4,null),('Désherber la parcelle Est','CULTURE',2,'07:30',4.0,null,2),
 ('Ramasser les œufs','RECOLTE',3,'07:00',2.0,1,null),('Vérifier le drainage','CULTURE',3,'06:30',1.5,null,1),('Rappel vaccin poulailler A','SOIN',3,'10:00',1.8,1,null),('Changer la litière du clapier','NETTOYAGE',4,'08:00',3.0,5,null),('Peser les porcs','SOIN',5,'09:00',1.5,7,null),('Préparer la récolte du mil','RECOLTE',6,'08:00',2.5,null,3)) x(t,k,d,h,n,r,p);
insert into devices(name,kind,room_id,simulated,last_seen) select 'Capteur '||name,'SENSOR',id,true,now() from rooms;
insert into devices(name,kind,room_id,simulated,last_seen) select 'Distributeur '||name,'FEEDER',id,true,now() from rooms where id in (1,2,4,7);
insert into devices(name,kind,room_id,simulated,stream_path,last_seen) values ('Caméra Poussinière','CAMERA',1,true,'demo-poussins',now()),('Caméra Basse-cour','CAMERA',3,true,'demo-poules',now()),('Caméra Pâturage','CAMERA',6,true,'demo-moutons',now());
insert into devices(name,kind,simulated,stream_path,battery,alt,speed,last_seen) values ('Drone 1','DRONE',true,'demo-drone',96,0,0,now());
insert into readings(device_id,room_id,temp,hum,nh3,at)
 select d.id,d.room_id,((r.temp_min+r.temp_max)/2+sin((extract(hour from t)-9)/24*2*pi())*2.6+random()*.8-.4)::numeric(4,1),(63-sin((extract(hour from t)-9)/24*2*pi())*9+random()*3-1.5)::numeric(4,1),(5+random()*5)::numeric(5,1),t
 from devices d join rooms r on r.id=d.room_id,generate_series(now()-interval '7 days',now(),'30 minutes') t where d.kind='SENSOR';
insert into feed_plans(room_id,item_id,at_time,qty,automatic) values (1,3,'06:30',70,true),(1,3,'16:30',65,true),(2,3,'06:30',64,true),(2,3,'16:30',60,true),(4,4,'07:00',14,true),(7,7,'07:30',45,true),(5,5,'08:00',12,false),(6,6,'08:30',60,false);
insert into feed_runs(plan_id,room_id,item_id,qty,status,automatic,user_id,at) select p.id,p.room_id,p.item_id,p.qty,'SERVI',p.automatic,case when p.automatic then null else 3 end,(current_date-d)+p.at_time from feed_plans p,generate_series(1,6) d;
insert into products(name,description,category,unit,price,item_id,species_id,per_unit,photo,sort) values
 ('Plateau de 30 œufs','Œufs frais de nos pondeuses, ramassés chaque matin.','OEUFS','plateau',2500,1,null,30,'/photos/oeufs.jpg',1),
 ('Carton de 12 plateaux','360 œufs, pour les boutiques et les restaurants.','OEUFS','carton',28500,1,null,360,'/photos/oeufs-carton.jpg',2),
 ('Œufs de caille, boîte de 20','Petits, fins et très nourrissants.','OEUFS','boîte',1200,2,null,20,'/photos/oeufs-caille.jpg',3),
 ('Poule pondeuse','Poule vaccinée, élevée chez nous.','VOLAILLE','poule',4500,null,1,1,'/photos/poule.jpg',10),('Coq','Beau coq de basse-cour.','VOLAILLE','coq',6000,null,2,1,'/photos/coq.jpg',11),('Caille','Caille prête à cuisiner ou à élever.','VOLAILLE','caille',1500,null,3,1,'/photos/caille.jpg',12),
 ('Lapin','Lapin nourri aux granulés et au fourrage.','BETAIL','lapin',7000,null,4,1,'/photos/lapin.jpg',20),('Mouton','Mouton suivi par notre agronome.','BETAIL','mouton',85000,null,5,1,'/photos/mouton.jpg',21),('Porc','Porc élevé à la ferme.','BETAIL','porc',95000,null,6,1,'/photos/porc.jpg',22),
 ('Maïs grain, sac de 50 kg','Récolte de nos parcelles.','CULTURES','sac',14000,8,null,50,'/photos/mais.jpg',30),('Soja grain, sac de 50 kg','Récolte de nos parcelles.','CULTURES','sac',25000,9,null,50,'/photos/soja.jpg',31),('Mil grain, sac de 50 kg','Récolte de nos parcelles.','CULTURES','sac',17500,10,null,50,'/photos/mil.jpg',32);
insert into ledger(direction,category,label,amount,method,user_id,at)
 select 'IN',case when random()<.7 then 'VENTE CAISSE' else 'VENTE EN LIGNE' end,'Ventes du jour',(45000+(360-d)*160+random()*60000)::bigint/100*100,(array['ESPECES','ESPECES','MOBILE','VIREMENT'])[1+floor(random()*4)::int],4,(current_date-d)+time '17:30' from generate_series(1,360) d;
insert into ledger(direction,category,label,amount,method,user_id,at) select 'OUT','ALIMENTATION','Achat d''aliments',(420000+random()*160000)::bigint/100*100,'VIREMENT',4,(current_date-d)+time '10:00' from generate_series(3,355,11) d;
insert into ledger(direction,category,label,amount,method,user_id,at) select 'OUT',c,l,(a*(.9+random()*.2))::bigint/100*100,'VIREMENT',4,m+interval '4 days 9 hours' from generate_series(date_trunc('month',now())-interval '11 months',date_trunc('month',now()),'1 month') m,(values ('SALAIRES','Salaires de l''équipe',780000),('SANTE','Vaccins et soins',95000),('ENERGIE','Électricité et carburant',120000),('ENTRETIEN','Réparations',60000)) x(c,l,a) where m+interval '4 days 9 hours'<now();
insert into budgets(month,category,amount) select date_trunc('month',current_date)::date,c,a from (values ('ALIMENTATION',1600000),('SALAIRES',850000),('ENERGIE',150000),('SANTE',120000),('ENTRETIEN',90000)) x(c,a);
insert into orders(code,user_id,status,payment_method,payment_status,subtotal,fee,total,distance_km,name,phone,address,lat,lng,pin,created_at,ready_at) values
 ('AV-'||lpad(nextval('order_seq')::text,5,'0'),7,'PRETE','LIVRAISON','ATTENTE',7500,2450,9950,13.0,'Ama','+228 00 00 00 07','Bè Kpota, près du marché',6.1590,1.2520,'4821',now()-interval '2 hours',now()-interval '1 hour'),
 ('AV-'||lpad(nextval('order_seq')::text,5,'0'),7,'NOUVELLE','LIVRAISON','ATTENTE',9000,2450,11450,13.0,'Ama','+228 00 00 00 07','Bè Kpota, près du marché',6.1590,1.2520,'7350',now()-interval '20 minutes',null);
insert into order_lines(order_id,product_id,name,unit,qty,price) values (1,1,'Plateau de 30 œufs','plateau',3,2500),(2,4,'Poule pondeuse','poule',2,4500);
