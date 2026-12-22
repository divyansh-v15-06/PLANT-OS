-- Seed baseline plant, zones, PLCs, and 15 machines (idempotent)
INSERT INTO plants (id, name, description)
VALUES ('PLANT-01', 'PLANT//OS Dairy Processing Facility', 'Software-only simulated dairy processing plant')
ON CONFLICT (id) DO NOTHING;

INSERT INTO zones (id, plant_id, name, description, plc_id) VALUES
  ('Z01', 'PLANT-01', 'Reception', 'Raw milk reception, filtration, and chilled storage', 'PLC-01'),
  ('Z02', 'PLANT-01', 'Processing', 'Balance, thermal pasteurization simulation, homogenization, holding, and diversion', 'PLC-02'),
  ('Z03', 'PLANT-01', 'Cooling and Storage', 'Post-process chilling and finished milk storage', 'PLC-03'),
  ('Z04', 'PLANT-01', 'Packaging', 'Bottle filling, capping, and case packaging', 'PLC-04'),
  ('Z05', 'PLANT-01', 'Utilities and CIP', 'Cleaning-in-place solution preparation, circulation, and return', 'PLC-05')
ON CONFLICT (id) DO NOTHING;

INSERT INTO plc_devices (id, name, zone_id, host, port, unit_id) VALUES
  ('PLC-01', 'Reception PLC', 'Z01', 'virtual-plc', 5021, 1),
  ('PLC-02', 'Processing PLC', 'Z02', 'virtual-plc', 5022, 2),
  ('PLC-03', 'Cooling & Storage PLC', 'Z03', 'virtual-plc', 5023, 3),
  ('PLC-04', 'Packaging PLC', 'Z04', 'virtual-plc', 5024, 4),
  ('PLC-05', 'Utilities & CIP PLC', 'Z05', 'virtual-plc', 5025, 5)
ON CONFLICT (id) DO NOTHING;

INSERT INTO machines (id, name, zone_id, plc_id, type) VALUES
  ('M-101', 'Reception Transfer Pump', 'Z01', 'PLC-01', 'centrifugal_pump'),
  ('M-102', 'Milk Filtration Unit', 'Z01', 'PLC-01', 'filter'),
  ('M-103', 'Raw Milk Storage Tank', 'Z01', 'PLC-01', 'storage_tank'),
  ('M-201', 'Balance Tank', 'Z02', 'PLC-02', 'process_tank'),
  ('M-202', 'Plate Heat Exchanger', 'Z02', 'PLC-02', 'heat_exchanger'),
  ('M-203', 'Homogenizer', 'Z02', 'PLC-02', 'homogenizer'),
  ('M-204', 'Holding Tube', 'Z02', 'PLC-02', 'holding_tube'),
  ('M-205', 'Diversion Valve', 'Z02', 'PLC-02', 'diversion_valve'),
  ('M-301', 'Cooling Unit', 'Z03', 'PLC-03', 'cooling_unit'),
  ('M-302', 'Processed Milk Storage Tank', 'Z03', 'PLC-03', 'storage_tank'),
  ('M-401', 'Bottle Filling Machine', 'Z04', 'PLC-04', 'filling_machine'),
  ('M-402', 'Capping and Packaging Unit', 'Z04', 'PLC-04', 'packaging_machine'),
  ('M-501', 'CIP Solution Tank', 'Z05', 'PLC-05', 'cip_tank'),
  ('M-502', 'CIP Circulation Pump', 'Z05', 'PLC-05', 'centrifugal_pump'),
  ('M-503', 'CIP Return Unit', 'Z05', 'PLC-05', 'cip_return')
ON CONFLICT (id) DO NOTHING;
