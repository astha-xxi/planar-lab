# PLANAR LAB

PLANAR LAB is an experimental computational-mechanics environment for planar linkage design. This build implements a four-bar mechanism workflow with interactive geometry, branch selection, cycle sampling, differentiated kinematics, inverse path synthesis, fabrication exports, and portable data deliverables.

## Implemented in build 0.2.0

- Four-bar position analysis using circle-circle intersection.
- Open and crossed assembly branches, geometry presets, and animated input crank.
- Grashof classification, transmission angle, loop-closure residual, and coupler locus.
- Velocity and acceleration analysis from differentiated vector loop-closure equations.
- Full-cycle sampling and CSV export.
- Deterministic bounded coordinate-search optimization against simple target paths.
- SVG coupler-trace export and versioned JSON project export.
- Six workspaces: Mechanism Studio, Mathematical Laboratory, Motion & Optimization Lab, CAD Export Studio, Interactive Web Demos, Developer Hub.
- Inverse Synthesis workspace with pointer drawing, CSV/SVG coordinate import, path resampling and seeded differential evolution.
- Fabrication Studio workspace with editable manufacturing settings, DXF/STL/SVG/PDF generation, validation, and ZIP fabrication packs.

## Run locally

Requires Node.js 18+.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Validation

```bash
npm test
npm run build
```

## Engineering conventions

- Planar four-bar linkage; ground pivot O2=(0,0), O4=(d,0).
- Length units: millimeters.
- UI angles: degrees; trigonometric calculations: radians.
- Positive angular direction: counter-clockwise.
- The velocity and acceleration solvers are intended for regular configurations. Near a toggle/singular configuration, the determinant of the linear system approaches zero and the result is returned as unavailable.
- The current path optimizer is a deterministic bounded coordinate search. It is useful for exploratory design but does not guarantee a global optimum.

## Explicit limitations

Native STEP solid modeling and a production-grade general multibody solver are not implemented. DXF entities, triangulated voxel-watertight STL components, SVG assembly templates, PDF vector templates, CSV, ZIP packs, and versioned mechanism JSON are implemented. STL holes are generated as physical voids in the tessellated voxel geometry. PDF and SVG dimensions are digitally checked, but no external printer or machine profile verification has been performed.

## Computational extension workspaces

The application now includes typed engine modules and connected workspaces for Dynamic Analysis, Assembly Validation, Tolerance Analysis, Control Code Generator, and Experimental Validation.

Implemented capabilities:
- Transmission-angle cycle sweeps, configurable warning regions, toggle/singular indicators, and static equilibrium residuals.
- Custom actuator data models and documented-limit comparisons. Stall torque is never presented as continuous torque.
- Z-layer assignment, joint hardware BOM quantities, and 2D/polygon plus 2.5D overlap checks.
- Seeded Monte Carlo kinematic sampling with nominal, sampled, RMS, maximum, and pointwise deviation statistics.
- Retained mechanism data fields for mass, inertia, materials, actuator settings, manufacturing settings, and validation results.
- Code generation for C++, Arduino-compatible C++, Python, and lookup-table metadata.
- CSV measurement import and predicted-versus-measured RMS, maximum, mean, phase, and timestamp-based velocity metrics.

The dynamic, assembly, tolerance, and experimental engines provide real numerical calculations, but they do not claim manufacturer specifications, external CAD validation, hardware deployments, or physical experimental results. Full swept-area collision, nonlinear multibody dynamics, and physically validated control profiles remain external-verification items.
