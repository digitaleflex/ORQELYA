-- Une phrase qui présente la campagne aux contributeurs.
alter table campagnes add column description text not null default '' check (char_length(description) <= 160);
