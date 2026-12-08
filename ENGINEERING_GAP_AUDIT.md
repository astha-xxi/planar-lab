# PLANAR LAB Engineering Gap Audit

Audit date: 2026-11-20
Repository: astha-xxi/planar-lab
Audit mode: read-only; no application functionality was modified
Application package version: 0.1.0
Test baseline: 9 test files, 37 tests passed
Production baseline: `npm run build` passed

## 1. Executive summary

PLANAR LAB is an existing React/TypeScript/Vite engineering application with a typed computational core under `src/engine`. The repository currently implements:

- Four-bar position and differentiated velocity/acceleration analysis
- Open/crossed assembly branches
- A Web Worker differential-evolution inverse-synthesis workflow
- Motion, transmission-angle, static-force, actuator, assembly, tolerance, fabrication, control, and experimental-analysis workspaces
- JSON, CSV, SVG, DXF, STL, PDF, and ZIP deliverables

The application is already a substantial prototype rather than a blank scaffold. However, several capability areas described in the engineering objective are only partial or provisional:

- Dynamics is not yet a complete planar Newton-Euler multibody implementation.
- Actuator comparison is extensible and distinguishes limit types, but it contains no verified manufacturer database.
- Collision checking is static 2D polygon plus Z-range overlap, not a three-dimensional or swept-cycle assembly check.
- Monte Carlo tolerance analysis is seeded and solves forward kinematics, but several declared tolerance inputs do not yet perturb the mechanism model.
- STL and DXF generation exist, but require more complete 3D component geometry and manufacturing-layer separation.
- Nesting has a deterministic row/bottom-left baseline, but no alternative algorithm comparison.
- Control generation provides forward-kinematics and lookup code, but not complete platform-specific actuator workflows.
- Experimental validation imports CSV measurements and calculates basic errors, but lacks coordinate calibration, robust phase alignment, repeatability, and time-series/error-over-time reports.
- Engineering-report generation is not yet a reproducible, comprehensive report subsystem.

## 2. Repository architecture

### Application shell

- `src/App.tsx`: React application shell, 13 UI workspace routes, mechanism state, inverse-synthesis worker integration, project import/export, and workspace-specific interfaces.
- `src/styles.css`: industrial dark visual system and layout.
- `src/main.tsx`: React entry point.

The README describes a six-workspace structure, while `src/App.tsx` currently exposes 13 named workspaces. The 13-workspace structure is the implemented UI structure and should be preserved or expanded coherently rather than replaced.

### Engine modules

| Module | Responsibility |
|---|---|
| `src/engine/fourBar.ts` | Position solve, vector-loop kinematics, Grashof classification, cycle sampling, coordinate-search optimization, RR/RP dyads |
| `src/engine/sharedMechanism.ts` | Versioned mechanism project metadata, serialization, and deserialization |
| `src/engine/inverseSynthesis/*` | Path processing, differential evolution, Nelder-Mead refinement, objective evaluation, and Web Worker execution |
| `src/engine/dynamics/*` | Transmission-angle analysis, static equilibrium, preliminary dynamic analysis, actuator comparison, and output torque data |
| `src/engine/assembly/*` | Z-layer assignment, joint BOM, polygon/Z-overlap collision, and assembly parameters |
| `src/engine/tolerance/*` | Seeded distributions and Monte Carlo forward-kinematic sampling |
| `src/engine/fabrication/*` | DXF/STL exports, SVG/PDF templates, validation, deterministic nesting, and fabrication ZIP packs |
| `src/engine/control/*` | Mechanism constants, forward-kinematics code, and lookup-table metadata |
| `src/engine/experimental/*` | Measurement CSV parsing and predicted-versus-measured basic metric calculation |

### Test infrastructure

- Vitest is configured through `package.json` and Vite.
- Tests are colocated as `src/engine/**/*.test.ts`.
- Nine test files cover four-bar geometry, inverse synthesis, dynamics/statics, assembly, tolerance, fabrication/nesting, control generation, and experimental CSV comparison.
- No browser end-to-end framework is present.
- No test artifact or coverage configuration is present.
- The baseline test suite and production build both pass.

## 3. Mechanism types and configurations

### Implemented

- Planary four-bar linkage with fixed ground pivots O2 and O4
- Open and crossed assembly branches
- Preset mechanisms and interactive link-length/pivot configuration
- Grashof classification
- Full-cycle 2°/2π-style numerical sampling
- Coupler-point path representation
- RR and RP dyad intersection solvers

### Gaps

- General multibody or kinematic-chain configurations are not implemented.
- Mechanisms are mostly constrained to the four-bar model in downstream engines.
- Inverse synthesis supports four-bar geometry and ground/coupler parameter regions.
- Ground-pivot offsets and local coupler points are retained in metadata and synthesis code.
- There is no complete mechanism-feature database for belts, gears, sliders, closed higher-order chains, or flexible components.

## 4. Inverse synthesis and optimization

### Implemented

- Pointer drawing, coordinate CSV import, and SVG path parsing
- Ordered path resampling
- Seeded differential evolution
- Bounded Nelder-Mead refinement
- Candidate RMS/max error, validity, feasibility, Grashof, and transmission-angle fields
- Web Worker progress, cancellation, and selected-candidate acceptance
- Deterministic coordinate-search optimization for crank/coupler/rocker lengths
- Reproducible project metadata containing synthesis settings and selected candidate

### Verification status

The inverse-synthesis implementation is existing code and must not be replaced. It has reproducibility tests for random values and differential evolution, resampling tests, invalid-geometry tests, cancellation tests, and project round-trip tests.

Numerical deficiencies still worth auditing during later implementation:

- `couplerPoint` includes ground-frame rotation, while candidate objective precision and full-cycle checks should consistently define the intended input/crank angle convention.
- Full-cycle feasibility is sampled at 10° increments, not a continuous mathematical full-cycle proof.
- Differential evolution defaults to a trial mutation and then Nelder-Mead refinement; convergence depends on seed, population, bounds, and time limit.
- Candidate `validSamples`, transmission range, full-cycle validity, and feasibility penalties interact in a complex score without documented benchmark scaling.

## 5. Kinematics

### Implemented

- Circle-circle position solution
- Open/crossed branch reflection
- Loop-closure residual
- Vector-loop differentiated velocity solve
- Angular acceleration solve
- Finite-difference kinematic test
- Full-cycle position/velocity/acceleration export
- Transmission-angle cycle sweep

### Insufficiently verified

- Near-singular behavior is detected with determinant thresholding, but no formal error bound or conditioning metric is exposed.
- Kinematic solutions do not calculate linear accelerations of all COM points or reaction load directions in a reusable cycle API.
- Invalid or boundary poses are handled, but chain consistency outside a four-bar configuration is not available.

## 6. Dynamics

### Implemented

- Static equilibrium for the crank, coupler, and rocker
- Global gravity and external forces/moments
- Joint-reaction unknowns
- Input torque and force/moment residuals
- Transmission-angle and toggle/singular analysis
- A preliminary dynamic module that calculates crank/coupler/rocker angular accelerations and several linear inertial quantities
- RMS/peak actuator demand fields
- A custom, unverified actuator model in the UI

### Missing or insufficient

- The dynamic implementation is not a complete Newton-Euler multibody solve.
- It does not solve and report all moving-link force/moment equations simultaneously with joint constraints.
- Coupler COM acceleration is not rigorously calculated from the coupler COM transform.
- The COM acceleration field in `dynamicAnalysis` is currently the supplied/default COM point rather than the integrated linear acceleration vector.
- Required torque is approximated as static input torque plus one inertial coupler moment; crank, rocker, and external-load dynamics are not solved consistently.
- Gravity and external forces/moments are represented in static load, but dynamic cycle residual tests are absent.
- Output load, peak and RMS torque cycle metrics, power, reaction-force variation, and actuator speed/power behavior are not complete.
- No analytical benchmark mechanism test proves rigid-body equations.

## 7. Actuator selection

### Implemented

- Extensible `ActuatorDefinition` interface
- Manufacturer/model fields
- Continuous, peak, stall torque, voltage/current, duty-cycle, source URL/reference, retrieval date, and torque-speed curve fields
- Linear torque-speed interpolation
- Linear stall-torque/no-load-speed fallback
- Peak/RMS comparison and explicit stall-limit warning
- `verifiedData` flag

### Gaps

- No verified actuator product database is included.
- The UI uses a hardcoded custom actuator and does not allow a durable searchable database.
- Comparison does not automatically evaluate every sample against curve limits at its operating speed.
- Duty-cycle, thermal, current, gearing, efficiency, inertia, and safety margins are not fully modeled.
- No margin policy or standards context is applied.
- Missing/unknown specifications are warning conditions rather than a complete selection workflow.

## 8. Collision and assembly analysis

### Implemented

- Z-layer assignment
- Joint hardware BOM
- Polygon SAT intersection
- Z-range overlap
- Static confirmed-interference event
- Convex polygon test

### Gaps

- There is no actual 3D assembly geometry or component transform model.
- Pins, fasteners, bearings, spacers, and ground supports are represented in BOM/layer inputs but not complete geometric solids.
- Assembly collision in the UI uses a separate demo rectangle pair, not the active mechanism.
- `detectCollisionsAtAngle` repeats static components and does not transform four-bar links or pins for the input angle.
- No broad-phase AABB/spatial structure is present.
- No sampled-cycle iteration or swept-volume method is implemented.
- Clearance, confirmed intersections, insufficient clearance, conservative warnings, and unchecked geometry are not fully classified.
- A sampled check must not be described as continuous swept-volume detection.

## 9. Tolerance and robustness analysis

### Implemented

- Uniform and normal distribution sampling
- Seeded Mulberry32 PRNG
- Repeated full four-bar forward-kinematic solves
- Nominal trajectory
- Trajectory point sample array
- Maximum/RMS positional deviation
- Pointwise standard deviation
- Worst run metadata
- Statistical reproducibility test

### Gaps

- `holeDiameter`, `pinDiameter`, `radialClearance`, and `bearingPlay` are declared but not applied to sampled kinematics.
- The current `pivotPosition` distribution is used as a single ground length perturbation, not independent pivot-coordinate or assembly-alignment perturbation.
- A single link-length distribution is applied independently to crank, coupler, and rocker because one nominal value is present in the settings.
- Invalid solves leave inconsistent trajectory indexing: nominal and trajectories may have different sample counts.
- Mean deviation and trajectory envelope are not first-class result fields.
- Sensitivity to individual geometric parameters is not calculated.
- Deterministic worst-case bounds are not implemented.
- Assembly alignment and hole/pin/clearance geometry are not incorporated.
- Seed, runs, distributions, and process settings are recorded in UI state but not reported as a standalone reproducible configuration.

## 10. Fabrication exports

### STL

- ASCII STL plate/link/spacer meshes
- Actual sheet thickness and nominal pivot holes
- Hole radius derived from hole diameter plus radial clearance
- Edge triangles and finite/watertight mesh validation
- Genuine voxel-style void geometry

### DXF

- AC1009 entities
- Crank/coupler/rocker/ground file entries
- CUT-like circle/line entities and `CENTERLINES`
- Millimeter units

### SVG/PDF

- A4 SVG/PDF assembly template
- Calibration square
- Page-scaling warning
- Ground and crank annotation

### ZIP

- DXF, STL, templates, mechanism settings, fabrication settings, and reports

### Gaps

- STL uses voxel tessellation and should not be presented as native CAD solid generation or machining-grade output.
- STL pivot-hole shape and dimensions need independent geometry/dimension verification for the intended process.
- STL links are plate shells, while coupler-specific geometry and component transforms are not complete.
- Ground support, pins, bearings, fasteners, spacers, and assembly orientation need explicit 3D component geometry.
- DXF lacks clearly separated `CUT`, `ENGRAVE`, `CENTERLINE`, `DIMENSION`, `REFERENCE`, and standardized labels.
- Current DXF files are only partial mechanism diagrams, and several exports call the crank DXF implementation with changed mechanism fields.
- BOM/assembly drawing dimensions are not a complete dimensioned fabrication drawing.
- PDF is hand-generated and only partially dimensioned.
- Printer/machine compatibility is explicitly not externally verified.
- No bill-of-materials export is present in the ZIP pack.

## 11. Nesting and fabrication optimization

### Implemented

- Deterministic raster-row nesting baseline
- 0°/90° rotations
- Rotation/grain flags
- Edge margin and spacing settings
- Sheet count and area-utilization metrics
- Polygon area and bounding-box calculations
- Baseline nesting test

### Gaps

- No alternative heuristic or optimization algorithm comparison
- No exact no-overlap polygon placement in the baseline
- Bounding boxes can be used, but actual part polygons are not tested for pairwise sheet intersection
- There is no bounding-area or computational-time benchmark comparison
- Grain restrictions are represented but not enforced
- Part order and first-fit behavior are not reported against identical benchmark datasets
- No global optimality claim is warranted

## 12. Control-system code generation

### Implemented

- C++/Arduino forward-kinematic constants and solve function
- Python four-bar solve
- Lookup-table metadata and bounded interpolation constants
- UI profiles for C++, Python, Arduino, WPILib, Java, and Kotlin
- CSV/JSON project data exported elsewhere

### Gaps

- WPILib-oriented C++, Java, and Kotlin profiles are UI names but do not generate distinct framework-ready code.
- No inverse-kinematics implementation is included in generated code.
- No actuator mapping, encoder/servo calibration, motion limits, or hardware error handling is generated.
- No hardware bus, motor controller, encoder, or sensor interfaces are modeled.
- Generated code is a starting implementation and requires hardware-specific testing.
- The lookup-table approximation error is always initialized to zero and is not calculated for interpolation.

## 13. Physical experimental validation

### Implemented

- Timestamp, X, Y, crank angle, and actuator-command CSV parser
- Predicted-versus-measured positional error
- Mean, RMS, and maximum positional error
- A provisional phase value based on the first measured crank angle
- Predicted and measured velocity-RMS error
- Predicted/measured trajectory SVG

### Gaps

- No coordinate-system calibration or rigid-body alignment is implemented.
- CSV time and crank-angle records are compared by index rather than timestamp or crank phase.
- Phase difference is not a cross-correlation or regression result; it is misnamed in the current implementation.
- No error-over-time series or repeatability across trials
- No multiple-trial mean/spread envelope
- No interpolation/resampling of measured points onto predicted phase
- No uncertainty for timestamps or coordinates
- No native tracking hardware workflow
- UI labels do not identify that no real experimental result has been fabricated

## 14. Engineering reports

### Implemented

- README and developer notes
- ZIP fabrication report JSON
- Mesh geometry report JSON
- Mechanism JSON project export
- Individual workspace numerical data

### Gaps

- No unified reproducible engineering report
- No report of software version, units, random seed, optimization settings, and known limitations in one document
- No integrated kinematic/dynamic/collision/tolerance/fabrication/experiment record
- No report/analysis provenance or reproducible export settings
- No bill of materials or dimensioned fabrication report
- No standardized PDF/Markdown/HTML report export

## 15. Usability and project workflows

### Implemented

- Clear project selection and 13-workspace navigation
- Interactive mechanism parameters and presets
- Trajectory pointer drawing and import
- Full-cycle sample export
- Mechanism JSON save/open
- ZIP fabrication exports
- CSV measurement import
- Explicit warnings and limitations in UI

### Gaps

- There is no recent-project browser or project-name editing workflow beyond metadata.
- Browser state is not automatically persisted; project loading relies on JSON import.
- Trajectory editing has pointer and undo/redo controls, but target point editing/import workflows need consistency checks.
- Invalid geometry handling is visible, though several analysis workspaces silently substitute nominal values or demo components.
- Onboarding and engineering documentation are incomplete.
- No centralized units/settings validation across workspaces.
- No engineering report or validation checklist ties results into one project.

## 16. Classification summary

Legend:

1. Implemented and verified
2. Implemented but insufficiently verified
3. Partially implemented
4. Not implemented

| Capability | Classification | Evidence and required completion |
|---|---:|---|
| Four-bar position solve | 1 | Analytical circle-circle solve, reachable/unreachable, branch, closure-residual tests |
| Four-bar kinematics | 1 | Angular velocity/acceleration and finite-difference test |
| Grashof and transmission-angle sweep | 1 | Cycle and classification tests |
| RR/RP dyads | 1 | Reachability and branch tests |
| Deterministic coordinate optimization | 2 | Implemented bounded search; no global optimum or broad benchmark verification |
| Inverse synthesis | 2 | Existing DE/NM implementation and reproducibility tests; audit numerical conventions and benchmarks |
| Static force equilibrium | 2 | Implemented residual test; lacks complete force/moment cycle and analytical benchmark matrix |
| Preliminary dynamic analysis | 3 | Limited acceleration/inertia calculation; not a complete Newton-Euler cycle solver |
| Joint reactions/output loads/dynamic torque/power | 4 | Not implemented completely |
| Actuator data model/comparison | 2 | Extensible fields and limit comparison; no verified manufacturer database or curve-by-cycle check |
| Z layers/BOM | 2 | Implemented numerical assignment and BOM tests; hardware assumptions remain generic |
| 2D polygon/Z-overlap collision | 2 | Implemented polygon and Z overlap tests; UI is not connected to active assembly motion |
| 3D assembly collision/swept cycle | 4 | No full 3D geometry or continuous/sampled motion architecture |
| Seeded Monte Carlo tolerance solve | 2 | Reproducible forward-kinematic sampling; incomplete parameter perturbation and sensitivity |
| Hole/pin/bearing/assembly tolerance model | 3 | Settings exist, but hole/pin/clearance/alignment values do not perturb kinematics |
| Deterministic tolerance worst case | 4 | Not implemented |
| ASCII STL plate geometry | 2 | Finite/watertight test, but no complete CAD verification or all-component assembly solids |
| DXF manufacturing layers | 3 | Entities and units exist; labels/layers/part-specific dimensions are incomplete |
| SVG/PDF 1:1 templates | 2 | Calibration and SVG/PDF tests; external print compatibility not verified |
| BOM/assembly/dimensioned fabrication report | 3 | Generic joint BOM and pack JSON exist; no complete report/drawing integration |
| Deterministic packing baseline | 2 | Deterministic algorithm and polygon-area test; actual polygon overlap and benchmarks incomplete |
| Alternative nesting heuristics | 4 | Not implemented |
| C++/Arduino/Python forward-kinematic code | 2 | Generated code comes from mechanism constants; runtime hardware verification absent |
| WPILib/FTC-specific code | 3 | Profile names exist; framework-specific implementations are incomplete |
| Actuator mapping/calibration/motion limits | 3 | UI identifies limits, but code generation is not complete |
| CSV experimental parsing | 2 | Parsing and basic metric tests; no calibration or repeatability |
| Coordinate calibration/alignment | 4 | Not implemented |
| Error-over-time/multi-trial repeatability | 4 | Not implemented |
| Comprehensive engineering reports | 3 | Individual reports exist, but no unified reproducible report subsystem |
| Project save/open | 2 | Versioned mechanism JSON save/open and synthesis metadata; no autosave/recent-project system |
| Privacy-safe usage telemetry | 4 | Not present and not required for the base implementation |

## 17. Cross-feature dependencies

1. Rigid-body dynamics depends on reliable four-bar position/velocity/acceleration data, complete COM/inertia metadata, and numerical cycle sampling.
2. Actuator evaluation depends on dynamic torque/power cycles and user-imported/verified actuator specifications.
3. 3D collision depends on the fabrication component-geometry model, thickness, pivot, pin, bearing, spacer, support, and assembly-transform metadata.
4. Tolerance analysis depends on forward kinematics plus independent parameter distributions and nominal assembly geometry.
5. STL/DXF fabrication depends on the shared mechanism and assembly component model rather than hardcoded UI values.
6. Nesting depends on accurate 2D component polygons and part rotation/grain constraints.
7. Control generation depends on kinematics, calibration conventions, actuator mapping, and tested motion limits.
8. Experimental validation depends on coordinate calibration, timestamp/phase alignment, nominal predictions, and recorded simulation settings.
9. Engineering reports depend on outputs from every prior subsystem and a software/configuration provenance model.

## 18. Recommended implementation sequence

### Phase 1: Dynamics and actuator evaluation

- Extend the dynamic module to solve all moving-link Newton-Euler equations and joint reactions.
- Report COM accelerations, required torque, output loads, force variation, peak/RMS torque, power, and residuals.
- Add analytical benchmark and equilibrium residual tests.
- Add a user-maintained/verified actuator database with source, access date, duty, and operating curves.
- Do not add unverified manufacturer values.

### Phase 2: Collision and tolerance

- Establish shared 3D assembly/component types and transforms.
- Add AABB broad-phase checks and polygon/polyhedral narrow-phase checks.
- Distinguish confirmed intersection, insufficient clearance, conservative warning, and unchecked geometry.
- Complete sampled-cycle collision status and clearly label all sampling limitations.
- Expand tolerance settings to independent link-length, pivot, hole/pin, clearance, bearing, and alignment distributions.
- Add trajectory mean/envelope, standard deviation, RMS/max, sensitivity, and worst-case mode.

### Phase 3: Fabrication and nesting

- Refine STL geometry and dimension validation.
- Separate DXF manufacturing layers and create dimensioned part drawings.
- Add BOM and assembly/dimensioned fabrication reports.
- Extend exports to verified SVG/PDF templates and 1:1 calibration references.
- Add an alternative nesting heuristic and identical benchmark comparisons.

### Phase 4: Control generation

- Generate genuinely distinct Arduino, C++, Python, WPILib, and FTC Java/Kotlin profiles.
- Add inverse kinematics where the actual mechanism model supports it.
- Add actuator mapping, calibration, limits, and hardware-review comments.

### Phase 5: Experimental validation

- Add coordinate calibration and affine/rigid alignment.
- Interpolate measurements onto timestamps/crank phase.
- Calculate error over time, phase differences, repeatability, and multi-trial statistics.
- Preserve raw measurements and simulation settings.

### Phase 6: Reports and usability

- Create unified Markdown/HTML/PDF engineering reports.
- Record software version, units, settings, seeds, data provenance, and limitations.
- Improve project persistence, onboarding, validation messages, and export workflows.
- Add a verification matrix and maintain it for every upgrade.

## 19. Baseline verification

Commands executed:

```text
npm test
npm run build
```

Results:

- 9 test files passed
- 37 tests passed
- 0 test failures
- Production TypeScript/Vite build passed
- Existing source and repository modifications were left untouched

This audit establishes only an initial engineering baseline. It does not claim all current capabilities are mathematically complete or physically validated.
