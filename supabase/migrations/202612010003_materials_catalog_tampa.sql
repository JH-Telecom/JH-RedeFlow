-- Tampa de CTO (01/12/2026): fora da aba 00. BD, mas lancada 50 vezes na CONSUMO REDE EXTERNA e citada nos cards de
-- baixa ("Tampa de cto"). Entra no catalogo para o lancamento e a automacao.
INSERT INTO public.material_catalog (code, description) VALUES (NULL, 'TAMPA PROTECAO CTO ISP PRESLEY DTC301')
ON CONFLICT (description) DO NOTHING;
