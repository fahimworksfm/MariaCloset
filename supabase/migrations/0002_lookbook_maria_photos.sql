-- Swap the homepage lookbook's original AI-generated photos for Maria's own outfits
-- on a display mannequin (public/lookbook/*.jpg).
--
-- Runs only while the homepage lookbook is still exactly the original five seed
-- tiles, matched by id and photo. If anyone has edited it in /admin/lookbook, this
-- does nothing and their edit stands. A fresh database gets the new tiles from the
-- seed instead (src/data/lookbook.ts), since the seed runs after migrations.
do $$
begin
  if (select count(*) from lookbook where closet is null) = 5
     and not exists (
       select 1 from lookbook
       where closet is null
         and (id, coalesce(image, '')) not in (
           ('grand-entrance', '/lookbook/wedding-feature.jpg'),
           ('after-dark',     '/lookbook/reception.jpg'),
           ('marigold-hour',  '/lookbook/mehndi.jpg'),
           ('quiet-edit',     '/lookbook/everyday.jpg'),
           ('the-details',    '/lookbook/details.jpg')
         )
     )
  then
    delete from lookbook where closet is null;
    insert into lookbook (id, kicker, title, caption, accent, image, video, item_id, closet, sort_order) values
      ('rose-anarkali',    'Mehndi & sangeet',  'Rose & Olive',
       'A deep rose anarkali with woven gold motifs, finished with an olive dupatta.',
       '#B23A5A', '/lookbook/rose-anarkali.jpg', null, null, null, 0),
      ('teal-gharara',     'Reception',         'After Dark',
       'Deep teal and a rose gharara, with a hand-embellished yoke that catches the light.',
       '#2F5A5E', '/lookbook/teal-gharara.jpg', null, null, null, 1),
      ('ivory-jacket-set', 'Wedding season',    'Ivory Hour',
       'A sheer ivory jacket set, embroidered with pearls and gold palms.',
       '#CDBFA6', '/lookbook/ivory-jacket-set.jpg', null, null, null, 2),
      ('gold-yoke-kurta',  'Dinners & soirées', 'Gold Thread',
       'A dark kurta with a maroon yoke worked in gold thread.',
       '#7A2232', '/lookbook/gold-yoke-kurta.jpg', null, null, null, 3),
      ('printed-skirt',    'Everyday luxe',     'Colour Story',
       'A printed lehenga skirt and a crisp red shirt: festive without the fuss.',
       '#2C6FB0', '/lookbook/printed-skirt.jpg', null, null, null, 4);
  end if;
end $$;
