insert into public.service_categories(name, slug, description, icon, sort_order) values
  ('Transport & livraison','transport','Déplacements, colis et objets.','Truck',1),
  ('Courrier & documents','courrier','Collecte et dépôt de documents.','FileText',2),
  ('Déménagement','demenagement','Transport de biens et aide au déménagement.','Package',3),
  ('Bricolage','bricolage','Petites réparations et interventions.','Wrench',4)
on conflict (slug) do nothing;

insert into public.services(category_id, name, slug, description, base_price) values
  ((select id from public.service_categories where slug='transport'), 'Course en ville', 'course-ville', 'Course rapide dans Niamey, véhicule adapté.', 1500),
  ((select id from public.service_categories where slug='transport'), 'Livraison de colis', 'livraison-colis', 'Transport d''un colis d''un point à un autre.', 1000),
  ((select id from public.service_categories where slug='transport'), 'Transport inter-quartiers', 'transport-inter-quartiers', 'Déplacement entre quartiers avec attente.', 2500),
  ((select id from public.service_categories where slug='courrier'), 'Dépôt de document', 'depot-document', 'Dépôt de courrier ou document à un guichet.', 800),
  ((select id from public.service_categories where slug='courrier'), 'Enlèvement de courrier', 'enlevement-courrier', 'Récupération et remise de courrier.', 800),
  ((select id from public.service_categories where slug='demenagement'), 'Déménagement studio', 'demenagement-studio', 'Déménagement d''un studio avec deux aides.', 15000),
  ((select id from public.service_categories where slug='demenagement'), 'Déménagement 2 pièces', 'demenagement-2-pieces', 'Déménagement complet d''un 2 pièces.', 25000),
  ((select id from public.service_categories where slug='bricolage'), 'Petite réparation', 'petite-reparation', 'Réparation courante (plomberie, électricité).', 5000),
  ((select id from public.service_categories where slug='bricolage'), 'Montage de meuble', 'montage-meuble', 'Montage de meubles et fixations murales.', 4000)
on conflict (slug) do nothing;

insert into public.platform_settings(key, value) values
  ('platform_fee_pct', '15'),
  ('support_phone', '+227 90 00 00 00')
on conflict (key) do nothing;
