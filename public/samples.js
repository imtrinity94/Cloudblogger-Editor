/* Sidebar samples. inputs are applied along with the code (values are JavaScript expressions). */
window.VRO_SAMPLES = [
    {
        group: "Real-world scripts",
        items: [
            {
                id: "rw-naming",
                title: "Next VM name (naming standard)",
                code: "// Request-time action: work out the next free hostname for a naming standard\n// like \"<base>-NN\" and build the FQDN from the environment's config element.\nvar existing = VcPlugin.getAllVirtualMachines(null, \"xpath:name[matches(.,'\" + baseName + \"-[0-9]+')]\");\nvar used = existing.map(function (vm) { return parseInt(vm.name.split(\"-\").pop(), 10); });\nSystem.log(\"Existing \" + baseName + \" VMs: \" + existing.map(function (vm) { return vm.name; }).join(\", \"));\n\nvar next = 1;\nwhile (used.indexOf(next) >= 0) next++;\nvar name = baseName + \"-\" + (next < 10 ? \"0\" + next : next);\n\nvar settings = Server.getConfigurationElementCategoryWithPath(\"Web/Settings\").configurationElements[0];\nvar domain = settings.getAttributeWithKey(\"domain\").value;\n\nSystem.log(\"Next name: \" + name + \".\" + domain);\nreturn name + \".\" + domain;\n",
                inputs: [
                    {
                        name: "baseName",
                        value: "\"web\""
                    }
                ]
            },
            {
                id: "rw-snapshot-report",
                title: "Snapshot age report (+ cleanup)",
                code: "// Daily hygiene: find snapshots older than the limit for the environment.\n// With dryRun = false it removes them; with true it only reports.\nvar envCe = null;\nServer.getConfigurationElementCategoryWithPath(\"Web/Environments\").configurationElements.forEach(function (ce) {\n    if (ce.name === env) envCe = ce;\n});\nif (!envCe) throw new Error(\"No configuration element for environment '\" + env + \"'\");\nvar maxAge = envCe.getAttributeWithKey(\"snapshotMaxAgeDays\").value;\nvar now = System.getCurrentTime();\nvar waitTask = System.getModule(\"com.vmware.library.vc.basic\").vim3WaitTaskEnd;\n\nvar rows = [\"vm,snapshot,ageDays,action\"];\nVcPlugin.getAllVirtualMachines().forEach(function (vm) {\n    if (!vm.snapshot) return;\n    vm.snapshot.rootSnapshotList.forEach(function (snap) {\n        var age = Math.floor((now - snap.createTime.getTime()) / 86400000);\n        if (age <= maxAge) return;\n        var action = dryRun ? \"would remove\" : \"removed\";\n        if (!dryRun) waitTask(vm.removeAllSnapshots_Task(), true, 2);\n        System.warn(vm.name + \": '\" + snap.name + \"' is \" + age + \" days old (limit \" + maxAge + \") - \" + action);\n        rows.push([vm.name, snap.name, age, action].join(\",\"));\n    });\n});\nSystem.log((rows.length - 1) + \" snapshot(s) over the limit\");\nreturn rows.join(\"\\n\");\n",
                inputs: [
                    {
                        name: "env",
                        value: "\"prod\""
                    },
                    {
                        name: "dryRun",
                        value: "true"
                    }
                ]
            },
            {
                id: "rw-compliance",
                title: "Compliance audit (tags, owner, tools)",
                code: "// Find VMs that break the standard: no tags, no owner in the notes,\n// or VMware Tools not running on a powered-on VM.\nvar findings = [];\nVcPlugin.getAllVirtualMachines().forEach(function (vm) {\n    if (vm.config.template) return;\n    var issues = [];\n    if (!vm.tags || vm.tags.length === 0) issues.push(\"no tags\");\n    if (!/Owner:/i.test(vm.config.annotation || \"\") && vm.tags.join().indexOf(\"app:\") < 0) issues.push(\"no owner\");\n    if (vm.runtime.powerState.value === \"poweredOn\" && vm.guest.toolsRunningStatus !== \"guestToolsRunning\") {\n        issues.push(\"tools not running\");\n    }\n    if (issues.length) {\n        System.warn(vm.name + \": \" + issues.join(\", \"));\n        findings.push({ vm: vm.name, issues: issues });\n    }\n});\nSystem.log(findings.length + \" non-compliant VM(s)\");\nreturn JSON.stringify(findings, null, 2);\n"
            },
            {
                id: "rw-ipam",
                title: "Allocate an IP from IPAM (REST)",
                code: "// Typical pre-provisioning step: look up the network in IPAM, reserve the next\n// IP and return everything the customization spec needs.\nvar ipam = RESTHostManager.getHost(RESTHostManager.getHosts()[0]);\n\nfunction call(method, url, body) {\n    var req = ipam.createRequest(method, url, body ? JSON.stringify(body) : null);\n    req.contentType = \"application/json\";\n    req.setHeader(\"Accept\", \"application/json\");\n    var resp = req.execute();\n    if (resp.statusCode >= 300) {\n        throw new Error(method + \" \" + url + \" failed: HTTP \" + resp.statusCode + \" \" + resp.contentAsString);\n    }\n    return JSON.parse(resp.contentAsString);\n}\n\nvar network = call(\"GET\", \"/networks?name=\" + encodeURIComponent(networkName))[0];\nif (!network) throw new Error(\"Network '\" + networkName + \"' not found in IPAM\");\nvar reservation = call(\"POST\", \"/networks/\" + network.id + \"/next-ip\", { hostname: hostname });\n\nvar dns = Server.getConfigurationElementCategoryWithPath(\"Web/Settings\")\n    .configurationElements[0].getAttributeWithKey(\"dnsServers\").value;\n\nvar result = new Properties();\nresult.put(\"ip\", reservation.ip);\nresult.put(\"cidr\", network.cidr);\nresult.put(\"gateway\", network.gateway);\nresult.put(\"dns\", dns.join(\",\"));\nSystem.log(\"Reserved \" + reservation.ip + \" for \" + hostname + \" in \" + network.cidr);\nreturn result;\n",
                inputs: [
                    {
                        name: "networkName",
                        value: "\"app-1010\""
                    },
                    {
                        name: "hostname",
                        value: "\"web-03\""
                    }
                ]
            },
            {
                id: "rw-retry",
                title: "REST call with retry & backoff",
                code: "// External systems fail. Retry with exponential backoff, then fail with a\n// message an operator can act on. (The CMDB mock always answers 503.)\nvar cmdb = RESTHostManager.getHost(RESTHostManager.getHosts()[1]);\nvar maxAttempts = 3, delayMs = 200;\n\nfor (var attempt = 1; attempt <= maxAttempts; attempt++) {\n    var resp = cmdb.createRequest(\"GET\", \"/ci/\" + ciName, null).execute();\n    if (resp.statusCode === 200) {\n        return JSON.parse(resp.contentAsString);\n    }\n    System.warn(\"Attempt \" + attempt + \"/\" + maxAttempts + \": HTTP \" + resp.statusCode);\n    if (resp.statusCode < 500 || attempt === maxAttempts) break;\n    System.sleep(delayMs);\n    delayMs *= 2;\n}\nthrow new Error(\"CMDB lookup for '\" + ciName + \"' failed after \" + attempt + \" attempt(s), last status \" + resp.statusCode);\n",
                inputs: [
                    {
                        name: "ciName",
                        value: "\"web-01\""
                    }
                ]
            },
            {
                id: "rw-capacity",
                title: "Cluster capacity & overcommit",
                code: "// Capacity check before a big request: physical vs allocated vCPU/RAM\n// for powered-on VMs, ignoring hosts in maintenance mode.\nvar hosts = VcPlugin.getAllHostSystems().filter(function (h) { return !h.runtime.inMaintenanceMode; });\nvar cores = 0, memGB = 0;\nhosts.forEach(function (h) {\n    cores += h.summary.hardware.numCpuCores;\n    memGB += h.summary.hardware.memorySize / 1073741824;\n});\n\nvar vcpu = 0, vramGB = 0;\nVcPlugin.getAllVirtualMachines().forEach(function (vm) {\n    if (vm.runtime.powerState.value !== \"poweredOn\") return;\n    vcpu += vm.config.hardware.numCPU;\n    vramGB += vm.config.hardware.memoryMB / 1024;\n});\n\nvar cpuRatio = (vcpu / cores).toFixed(2);\nvar memPct = (vramGB / memGB * 100).toFixed(1);\nSystem.log(\"Hosts in service: \" + hosts.length + \" (\" + cores + \" cores, \" + memGB + \" GB)\");\nSystem.log(\"Allocated: \" + vcpu + \" vCPU, \" + vramGB + \" GB\");\nSystem.log(\"vCPU:pCPU = \" + cpuRatio + \":1, memory used \" + memPct + \"%\");\nif (vcpu + requestedCpu > cores * maxRatio) {\n    throw new Error(\"Request for \" + requestedCpu + \" vCPU would exceed \" + maxRatio + \":1 overcommit\");\n}\nreturn \"OK to place \" + requestedCpu + \" vCPU\";\n",
                inputs: [
                    {
                        name: "requestedCpu",
                        value: "16"
                    },
                    {
                        name: "maxRatio",
                        value: "4"
                    }
                ]
            },
            {
                id: "rw-vra-subscription",
                title: "VCFA/vRA subscription: read inputProperties",
                code: "// Event broker subscription action (e.g. compute.provision.pre). The payload\n// arrives as inputProperties; return the custom properties you want to change.\nSystem.log(\"Event for: \" + inputProperties.resourceNames.join(\", \"));\nvar cp = inputProperties.customProperties || {};\n\nvar env = cp.environment || \"dev\";\nvar envCe = Server.getConfigurationElementCategoryWithPath(\"Web/Environments\")\n    .configurationElements.filter(function (ce) { return ce.name === env; })[0];\n\nvar out = new Properties();\nvar updated = {};\nfor (var k in cp) updated[k] = cp[k];\nupdated.network = envCe.getAttributeWithKey(\"network\").value;\nupdated.approvalRequired = String(envCe.getAttributeWithKey(\"approvalRequired\").value);\nupdated.requestedBy = System.getContext().getParameter(\"__asd_requestedBy\");\nout.put(\"customProperties\", updated);\n\nSystem.log(\"Network -> \" + updated.network + \", approval required: \" + updated.approvalRequired);\nreturn out;\n",
                inputs: [
                    {
                        name: "inputProperties",
                        value: "{ resourceNames: [\"web-03\"], customProperties: { environment: \"prod\", app: \"shop\", size: \"medium\" } }"
                    }
                ]
            },
            {
                id: "rw-validate",
                title: "Validate a VM request",
                code: "// Custom form validation: return every problem at once instead of failing\n// on the first. Limits come from the configuration element.\nvar settings = Server.getConfigurationElementCategoryWithPath(\"Web/Settings\").configurationElements[0];\nvar maxCpu = settings.getAttributeWithKey(\"maxCpu\").value;\nvar errors = [];\n\nif (!/^[a-z][a-z0-9-]{1,13}[a-z0-9]$/.test(hostname)) {\n    errors.push(\"Hostname '\" + hostname + \"' must be 3-15 chars: lower case, digits, hyphens, starting with a letter\");\n}\nif (VcPlugin.getAllVirtualMachines(null, \"xpath:name='\" + hostname + \"'\").length) {\n    errors.push(\"A VM named '\" + hostname + \"' already exists\");\n}\nif (cpu > maxCpu) errors.push(\"CPU \" + cpu + \" is above the limit of \" + maxCpu);\nif (memoryGB % 2 !== 0) errors.push(\"Memory must be a multiple of 2 GB\");\n\nerrors.forEach(function (e) { System.warn(e); });\nreturn errors.length ? errors.join(\"\\n\") : \"\";\n",
                inputs: [
                    {
                        name: "hostname",
                        value: "\"Web_01\""
                    },
                    {
                        name: "cpu",
                        value: "12"
                    },
                    {
                        name: "memoryGB",
                        value: "5"
                    }
                ]
            },
            {
                id: "rw-modern-9x",
                title: "Snapshot report in ES6 syntax",
                code: "// Same idea as the snapshot report, written with ES6 features Orchestrator 9.1 parses.\n// An 8.x server would stop at the first arrow function, so keep ES5.1 for packages\n// that must run there. (No console.log: 9.1 has no console object.)\nconst now = System.getCurrentTime();\nconst ageDays = snap => Math.floor((now - snap.createTime.getTime()) / 86400000);\n\nconst old = VcPlugin.getAllVirtualMachines()\n    .filter(vm => vm.snapshot)\n    .flatMap(vm => vm.snapshot.rootSnapshotList.map(s => ({ vm: vm.name, snap: s.name, age: ageDays(s) })))\n    .filter(r => r.age > limit);\n\nold.forEach(r => System.log(`${r.vm}: ${r.snap} (${r.age} days)`));\nreturn Object.fromEntries(old.map(r => [r.vm, r.age]));\n",
                inputs: [
                    {
                        name: "limit",
                        value: "7"
                    }
                ]
            }
        ]
    },
    {
        group: "Basics",
        items: [
            {
                id: "hello",
                title: "System.log & friends",
                code: "System.log(\"Hello from Orchestrator\");\nSystem.warn(\"A warning\");\nSystem.error(\"An error line (the run still succeeds)\");\nSystem.debug(\"Debug output\");\n\n// Objects print the way Orchestrator prints them:\nSystem.log({ a: 1 });          // [object Object]\nSystem.log(JSON.stringify({ a: 1 }));\n"
            },
            {
                id: "action-inputs",
                title: "Inputs & return value",
                inputs: [
                    {
                        name: "firstName",
                        value: "\"Mayank\""
                    },
                    {
                        name: "count",
                        value: "3"
                    }
                ],
                code: "// Actions run wrapped in a function, so `return` works.\n// Inputs come from the Inputs tab (values are JavaScript expressions).\nvar names = [];\nfor (var i = 0; i < count; i++) {\n    names.push(firstName + \"-\" + (i + 1));\n}\nSystem.log(\"Generated \" + names.length + \" names\");\nreturn names;\n"
            }
        ]
    },
    {
        group: "vCenter (mock)",
        items: [
            {
                id: "list-vms",
                title: "List VMs",
                code: "var vms = VcPlugin.getAllVirtualMachines();\nfor (var i = 0; i < vms.length; i++) {\n    var vm = vms[i];\n    System.log(vm.name + \"  \" + vm.runtime.powerState.value + \"  \" +\n        vm.config.hardware.numCPU + \" vCPU / \" + vm.config.hardware.memoryMB + \" MB\" +\n        (vm.config.template ? \"  [template]\" : \"\"));\n}\nreturn vms.length;\n"
            },
            {
                id: "power-on",
                title: "Power on & wait for task",
                inputs: [
                    {
                        name: "vm",
                        value: "Server.findForType(\"VC:VirtualMachine\", \"vcsa01.vmw.lab,vm-104\")"
                    }
                ],
                code: "System.log(\"Before: \" + vm.runtime.powerState.value);\nvar task = vm.powerOnVM_Task(null);\nSystem.getModule(\"com.vmware.library.vc.basic\").vim3WaitTaskEnd(task, true, 2);\nSystem.log(\"After: \" + vm.runtime.powerState.value);\nreturn vm;\n"
            },
            {
                id: "power-off-prod",
                title: "Filter by xpath & power off",
                code: "var web = VcPlugin.getAllVirtualMachines(null, \"xpath:name[matches(.,'web-.*')]\");\nweb.forEach(function (vm) {\n    if (vm.runtime.powerState.value === \"poweredOn\") {\n        var t = vm.powerOffVM_Task();\n        System.getModule(\"com.vmware.library.vc.basic\").vim3WaitTaskEnd(t, true, 2);\n        System.log(vm.name + \" powered off\");\n    }\n});\n"
            },
            {
                id: "reconfig",
                title: "Reconfigure CPU / memory",
                inputs: [
                    {
                        name: "vm",
                        value: "VcPlugin.getAllVirtualMachines()[0]"
                    },
                    {
                        name: "cpu",
                        value: "4"
                    },
                    {
                        name: "memGB",
                        value: "8"
                    }
                ],
                code: "var spec = new VcVirtualMachineConfigSpec();\nspec.numCPUs = cpu;\nspec.memoryMB = memGB * 1024;\nvar task = vm.reconfigVM_Task(spec);\nSystem.getModule(\"com.vmware.library.vc.basic\").vim3WaitTaskEnd(task, true, 2);\nSystem.log(vm.name + \" now \" + vm.config.hardware.numCPU + \" vCPU / \" + vm.config.hardware.memoryMB + \" MB\");\n"
            },
            {
                id: "template-error",
                title: "Task error handling",
                code: "var tpl = VcPlugin.getAllVirtualMachines(null, \"xpath:name='tpl-ubuntu-24'\")[0];\ntry {\n    System.getModule(\"com.vmware.library.vc.basic\").vim3WaitTaskEnd(tpl.powerOnVM_Task(), true, 2);\n} catch (e) {\n    System.error(\"Power on failed: \" + e.message);\n}\n"
            }
        ]
    },
    {
        group: "Library: virtual machines",
        items: [
            {
                id: "lib-power-cycle",
                title: "Power cycle with Library actions",
                inputs: [
                    {
                        name: "vm",
                        value: "Server.findForType(\"VC:VirtualMachine\", \"vcsa01.vmw.lab,vm-110\")"
                    }
                ],
                code: "// Power operations through the Library actions most workflows call\n// (com.vmware.library.vc.vm.power). Each returns a VC:Task or waits itself.\nvar power = System.getModule(\"com.vmware.library.vc.vm.power\");\nvar describe = System.getModule(\"com.vmware.library.vc.vm\").describeVirtualMachine;\nvar waitTask = System.getModule(\"com.vmware.library.vc.basic\").vim3WaitTaskEnd;\n\nSystem.log(describe(vm));\n\n// startVM also resumes a suspended VM\nwaitTask(power.startVM(vm, null), true, 2);\nSystem.log(describe(vm));\n\n// Guest shutdown needs VMware Tools; shutdownVMAndForce falls back to a hard power off\npower.shutdownVMAndForce(vm, 1, 5);\nSystem.log(describe(vm));\n\nreturn vm.runtime.powerState.value;\n"
            },
            {
                id: "lib-bulk-power",
                title: "Start all VMs matching a pattern",
                inputs: [
                    {
                        name: "pattern",
                        value: "\"^dev-\""
                    },
                    {
                        name: "dryRun",
                        value: "false"
                    }
                ],
                code: "// Start every VM whose name matches a pattern, skipping templates and VMs\n// that are already running. One failure doesn't stop the rest.\nvar vms = System.getModule(\"com.vmware.library.vc.vm\").getAllVMsMatchingRegexp(pattern);\nvar waitTask = System.getModule(\"com.vmware.library.vc.basic\").vim3WaitTaskEnd;\nvar started = [], skipped = [], failed = [];\n\nfor (var i = 0; i < vms.length; i++) {\n    var vm = vms[i];\n    if (vm.config.template || vm.runtime.powerState.value === \"poweredOn\") {\n        skipped.push(vm.name);\n        continue;\n    }\n    if (dryRun) {\n        System.log(\"Would start \" + vm.name + \" (\" + vm.runtime.powerState.value + \")\");\n        continue;\n    }\n    try {\n        waitTask(System.getModule(\"com.vmware.library.vc.vm.power\").startVM(vm, null), true, 2);\n        started.push(vm.name);\n    } catch (e) {\n        System.error(vm.name + \": \" + e.message);\n        failed.push(vm.name);\n    }\n}\nSystem.log(\"Started: \" + (started.join(\", \") || \"none\"));\nSystem.log(\"Skipped: \" + (skipped.join(\", \") || \"none\"));\nif (failed.length) System.warn(\"Failed: \" + failed.join(\", \"));\nreturn started.length;\n"
            },
            {
                id: "lib-snapshot-guard",
                title: "Snapshot, change, roll back",
                inputs: [
                    {
                        name: "vm",
                        value: "Server.findForType(\"VC:VirtualMachine\", \"vcsa01.vmw.lab,vm-106\")"
                    },
                    {
                        name: "newCpu",
                        value: "12"
                    }
                ],
                code: "// Change pattern: snapshot first, make the change, check the result, and\n// roll back to the snapshot if the check fails. The limit is in a config element.\n// memory = true keeps a running VM running when it is reverted; a snapshot\n// without memory powers the VM off on revert, as on a real vCenter.\nvar snap = System.getModule(\"com.vmware.library.vc.vm.snapshot\");\nvar waitTask = System.getModule(\"com.vmware.library.vc.basic\").vim3WaitTaskEnd;\nvar settings = Server.getConfigurationElementCategoryWithPath(\"Web/Settings\").configurationElements[0];\nvar maxCpu = settings.getAttributeWithKey(\"maxCpu\").value;\n\nvar label = \"pre-resize-\" + System.formatDate(new Date(), \"yyyyMMdd-HHmm\");\nwaitTask(snap.createSnapshot(vm, label, \"Before vCPU change\", true, false), true, 2);\nSystem.log(\"Snapshot '\" + label + \"' taken (\" + vm.config.hardware.numCPU + \" vCPU)\");\n\ntry {\n    waitTask(System.getModule(\"com.vmware.library.vc.vm\").changeVMvCPU(vm, newCpu), true, 2);\n    System.log(vm.name + \" now has \" + vm.config.hardware.numCPU + \" vCPU\");\n    if (vm.config.hardware.numCPU > maxCpu) {\n        throw new Error(vm.config.hardware.numCPU + \" vCPU is over the limit of \" + maxCpu);\n    }\n} catch (e) {\n    System.error(\"Check failed: \" + e.message + \" - reverting\");\n    waitTask(snap.revertToCurrentSnapshot(vm, null), true, 2);\n    System.log(\"Reverted to '\" + vm.snapshot.currentSnapshot.name + \"': \" + vm.config.hardware.numCPU + \" vCPU, \" + vm.runtime.powerState.value);\n}\nreturn vm.config.hardware.numCPU;\n"
            },
            {
                id: "lib-snapshot-keep",
                title: "Keep the newest N snapshots",
                inputs: [
                    {
                        name: "vm",
                        value: "Server.findForType(\"VC:VirtualMachine\", \"vcsa01.vmw.lab,vm-109\")"
                    },
                    {
                        name: "keep",
                        value: "1"
                    }
                ],
                code: "// Keep the newest N snapshots of a VM and remove the rest, oldest first.\n// Prints the snapshot tree before and after.\nvar snap = System.getModule(\"com.vmware.library.vc.vm.snapshot\");\n\nfunction printTree(list, depth) {\n    for (var i = 0; i < (list || []).length; i++) {\n        var t = list[i];\n        var age = Math.floor((System.getCurrentTime() - t.createTime.getTime()) / 86400000);\n        System.log(new Array(depth * 2 + 1).join(\" \") + \"- \" + t.name + \" (\" + age + \" days)\");\n        printTree(t.childSnapshotList, depth + 1);\n    }\n}\n\nvar all = snap.getAllSnapshotsOfVM(vm);\nSystem.log(vm.name + \" has \" + all.length + \" snapshot(s):\");\nprintTree(vm.snapshot ? vm.snapshot.rootSnapshotList : [], 1);\n\nvar extra = all.length - keep;\nif (extra > 0) {\n    snap.removeOldestSnapshotOfVM(vm, extra);\n    System.log(\"Removed \" + extra + \"; now:\");\n    printTree(vm.snapshot ? vm.snapshot.rootSnapshotList : [], 1);\n} else {\n    System.log(\"Nothing to remove\");\n}\nreturn snap.getAllSnapshotsOfVM(vm).length;\n"
            },
            {
                id: "lib-clone",
                title: "Deploy from template with customization",
                inputs: [
                    {
                        name: "templateName",
                        value: "\"tpl-ubuntu-24\""
                    },
                    {
                        name: "vmName",
                        value: "\"dev-api-03\""
                    },
                    {
                        name: "folderName",
                        value: "\"Dev\""
                    },
                    {
                        name: "poolName",
                        value: "\"Dev\""
                    },
                    {
                        name: "ipAddress",
                        value: "\"10.20.30.13\""
                    }
                ],
                code: "// Deploy a VM from a template into a folder and resource pool, set the guest\n// hostname and IP through a customization spec, and power it on.\n// Deploying from a template needs a resource pool in the relocate spec.\nfunction byName(list, name, what) {\n    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];\n    throw new Error(what + \" '\" + name + \"' not found\");\n}\nvar template = byName(VcPlugin.getAllVirtualMachines(), templateName, \"Template\");\nvar folder = byName(VcPlugin.getAllVmFolders(), folderName, \"Folder\");\nvar pool = byName(System.getModule(\"com.vmware.library.vc.resourcePool\").getAllResourcePool(), poolName, \"Resource pool\");\n\nvar location = new VcVirtualMachineRelocateSpec();\nlocation.pool = pool;\n\nvar identity = new VcCustomizationLinuxPrep();\nidentity.hostName = new VcCustomizationFixedName();\nidentity.hostName.name = vmName;\nidentity.domain = \"vmw.lab\";\n\nvar adapter = new VcCustomizationIPSettings();\nadapter.ip = new VcCustomizationFixedIp();\nadapter.ip.ipAddress = ipAddress;\nvar nic = new VcCustomizationAdapterMapping();\nnic.adapter = adapter;\n\nvar custom = new VcCustomizationSpec();\ncustom.identity = identity;\ncustom.nicSettingMap = [nic];\n\nvar spec = new VcVirtualMachineCloneSpec();\nspec.location = location;\nspec.customization = custom;\nspec.powerOn = true;\n\nvar task = template.cloneVM_Task(folder, vmName, spec);\nvar vm = System.getModule(\"com.vmware.library.vc.basic\").vim3WaitTaskEnd(task, true, 2);\nSystem.log(\"Deployed \" + vm.name + \" on \" + vm.runtime.host.name + \" in pool \" + vm.resourcePool.name + \", folder \" + vm.parent.name);\nSystem.log(\"Guest: \" + vm.guest.hostName + \" / \" + vm.guest.ipAddress + \" (\" + vm.runtime.powerState.value + \")\");\nreturn vm;\n"
            },
            {
                id: "lib-decommission",
                title: "Decommission a VM safely",
                inputs: [
                    {
                        name: "vm",
                        value: "Server.findForType(\"VC:VirtualMachine\", \"vcsa01.vmw.lab,vm-104\")"
                    },
                    {
                        name: "dryRun",
                        value: "false"
                    }
                ],
                code: "// Decommission with safety checks: refuse production VMs, power off,\n// remove snapshots, then delete. With dryRun = true it only reports.\nvar lib = System.getModule(\"com.vmware.library.vc.vm\");\nvar waitTask = System.getModule(\"com.vmware.library.vc.basic\").vim3WaitTaskEnd;\n\nif ((vm.tags || []).indexOf(\"env:prod\") >= 0) {\n    throw new Error(vm.name + \" is tagged env:prod; decommission it through a change request\");\n}\nvar steps = [];\nif (vm.runtime.powerState.value !== \"poweredOff\") steps.push(\"power off\");\nif (vm.snapshot) steps.push(\"remove \" + System.getModule(\"com.vmware.library.vc.vm.snapshot\").getAllSnapshotsOfVM(vm).length + \" snapshot(s)\");\nsteps.push(\"delete from inventory and disk\");\nSystem.log(vm.name + \": \" + steps.join(\", then \"));\nif (dryRun) return \"dry run\";\n\nif (vm.runtime.powerState.value !== \"poweredOff\") {\n    waitTask(System.getModule(\"com.vmware.library.vc.vm.power\").forcePowerOff(vm), true, 2);\n}\nif (vm.snapshot) {\n    waitTask(System.getModule(\"com.vmware.library.vc.vm.snapshot\").removeAllSnapshot(vm), true, 2);\n}\nwaitTask(lib.destroyVm(vm), true, 2);\nSystem.log(vm.name + \" deleted; \" + lib.getAllVMs().length + \" VMs left\");\nreturn \"deleted\";\n"
            }
        ]
    },
    {
        group: "Library: clusters, hosts & storage",
        items: [
            {
                id: "lib-cluster-report",
                title: "Cluster health report",
                code: "// Cluster health: DRS / HA, hosts in maintenance, VM count and memory use.\nvar cl = System.getModule(\"com.vmware.library.vc.cluster\");\nvar report = new Properties();\n\nVcPlugin.getAllClusterComputeResources().forEach(function (c) {\n    var hosts = cl.getAllHostSystemsOfCluster(c);\n    var vms = cl.getAllVMsOfCluster(c);\n    var on = vms.filter(function (vm) { return vm.runtime.powerState.value === \"poweredOn\"; });\n    var maint = hosts.filter(function (h) { return h.runtime.inMaintenanceMode; });\n    var usedMb = 0, totalMb = 0;\n    hosts.forEach(function (h) {\n        usedMb += h.summary.quickStats.overallMemoryUsage;\n        if (!h.runtime.inMaintenanceMode) totalMb += h.summary.hardware.memorySize / 1048576;\n    });\n    var pct = totalMb ? Math.round(usedMb / totalMb * 100) : 0;\n\n    System.log(c.name + \": DRS \" + (cl.drsEnabledCluster(c) ? \"on\" : \"OFF\") + \", HA \" + (cl.haEnabledCluster(c) ? \"on\" : \"OFF\") +\n        \", hosts \" + (hosts.length - maint.length) + \"/\" + hosts.length + \", VMs \" + on.length + \"/\" + vms.length + \" on, memory \" + pct + \"%\");\n    if (maint.length) System.warn(c.name + \": in maintenance: \" + maint.map(function (h) { return h.name; }).join(\", \"));\n    if (!cl.drsEnabledCluster(c)) System.warn(c.name + \": DRS is off, so VMs won't be balanced or evacuated automatically\");\n    report.put(c.name, pct);\n});\nreturn report;\n"
            },
            {
                id: "lib-host-maintenance",
                title: "Host maintenance mode with DRS",
                inputs: [
                    {
                        name: "hostName",
                        value: "\"esx01.vmw.lab\""
                    },
                    {
                        name: "exitAfter",
                        value: "true"
                    }
                ],
                code: "// Put a host into maintenance mode. With DRS fully automated the running VMs\n// move to other hosts first; otherwise the task fails and nothing changes.\nvar host = System.getModule(\"com.vmware.library.vc.host\").getAllHostSystemsMatchingRegexp(\"^\" + hostName + \"$\")[0];\nif (!host) throw new Error(\"Host \" + hostName + \" not found\");\nvar waitTask = System.getModule(\"com.vmware.library.vc.basic\").vim3WaitTaskEnd;\n\nvar running = host.vm.filter(function (vm) { return vm.runtime.powerState.value === \"poweredOn\"; });\nvar drs = host.parent.configurationEx.drsConfig;\nSystem.log(host.name + \" in \" + host.parent.name + \": \" + running.length + \" running VM(s), DRS \" +\n    (drs.enabled ? drs.defaultVmBehavior.value : \"off\"));\n\nwaitTask(host.enterMaintenanceMode_Task(600, false), true, 2);\nrunning.forEach(function (vm) { System.log(\"  \" + vm.name + \" -> \" + vm.runtime.host.name); });\nSystem.log(host.name + \" is in maintenance mode\");\n\nif (exitAfter) {\n    waitTask(host.exitMaintenanceMode_Task(600), true, 2);\n    System.log(host.name + \" is back in service\");\n}\nreturn host.runtime.inMaintenanceMode;\n"
            },
            {
                id: "lib-least-loaded",
                title: "Least-loaded host for placement",
                inputs: [
                    {
                        name: "clusterName",
                        value: "\"Cluster-01\""
                    }
                ],
                code: "// Placement helper: the host in a cluster with the most free memory,\n// ignoring hosts in maintenance mode. Typical request-time action.\nvar cluster = VcPlugin.getAllClusterComputeResources().filter(function (c) { return c.name === clusterName; })[0];\nif (!cluster) throw new Error(\"Cluster \" + clusterName + \" not found\");\n\nvar best = null, bestFree = -1;\nSystem.getModule(\"com.vmware.library.vc.cluster\").getAllHostSystemsOfCluster(cluster).forEach(function (h) {\n    if (h.runtime.inMaintenanceMode) {\n        System.log(h.name + \": in maintenance, skipped\");\n        return;\n    }\n    var freeMb = h.summary.hardware.memorySize / 1048576 - h.summary.quickStats.overallMemoryUsage;\n    System.log(h.name + \": \" + Math.round(freeMb / 1024) + \" GB free, \" + h.vm.length + \" VMs\");\n    if (freeMb > bestFree) { best = h; bestFree = freeMb; }\n});\nSystem.log(\"Use \" + best.name);\nreturn best;\n"
            },
            {
                id: "lib-datastore-alert",
                title: "Datastore free-space alert",
                inputs: [
                    {
                        name: "thresholdPct",
                        value: "10"
                    }
                ],
                code: "// Free-space check: warn about datastores under the threshold and list the\n// VMs on them, largest first, as candidates to move.\nvar ds = System.getModule(\"com.vmware.library.vc.datastore\");\nvar low = [];\n\nds.getAllDatastores().forEach(function (d) {\n    var freeMb = ds.getDatastoreFreeSize(d);\n    var pct = Math.round(d.summary.freeSpace / d.summary.capacity * 100);\n    var line = d.name + \" (\" + d.summary.type + \"): \" + Math.round(freeMb / 1024) + \" GB free, \" + pct + \"%\";\n    if (pct >= thresholdPct) {\n        System.log(line);\n        return;\n    }\n    System.warn(line + \" - under \" + thresholdPct + \"%\");\n    low.push(d.name);\n    ds.getAllVMsOfDatastore(d)\n        .sort(function (a, b) { return b.summary.storage.committed - a.summary.storage.committed; })\n        .forEach(function (vm) {\n            System.log(\"  \" + vm.name + \": \" + Math.round(vm.summary.storage.committed / 1073741824) + \" GB\");\n        });\n});\nreturn low;\n"
            },
            {
                id: "lib-where-is-vm",
                title: "Where does this VM live?",
                inputs: [
                    {
                        name: "vm",
                        value: "Server.findForType(\"VC:VirtualMachine\", \"vcsa01.vmw.lab,vm-103\")"
                    }
                ],
                code: "// Where does a VM live? Cluster, host, resource pool path, folder path,\n// datastores and networks, as Properties for a form or a report.\nfunction path(obj, stopType) {\n    var parts = [];\n    for (var o = obj; o && o.vimType !== stopType && o.vimType !== \"Datacenter\"; o = o.parent) {\n        if (o.name !== \"vm\" && o.name !== \"Resources\") parts.unshift(o.name);\n    }\n    return parts.join(\"/\") || \"(root)\";\n}\nvar p = new Properties();\np.put(\"cluster\", System.getModule(\"com.vmware.library.vc.cluster\").getComputeResourceOfVm(vm).name);\np.put(\"host\", vm.runtime.host ? vm.runtime.host.name : \"\");\np.put(\"resourcePool\", vm.resourcePool ? path(vm.resourcePool, \"ClusterComputeResource\") : \"(template)\");\np.put(\"folder\", path(vm.parent, \"Datacenter\"));\np.put(\"datastores\", vm.datastore.map(function (d) { return d.name; }).join(\", \"));\np.put(\"networks\", vm.network.map(function (n) { return n.name; }).join(\", \"));\np.keys.forEach(function (k) { System.log(k + \": \" + p.get(k)); });\nreturn p;\n"
            }
        ]
    },
    {
        group: "Library: folders, pools & networks",
        items: [
            {
                id: "lib-folder-tree",
                title: "VM folder tree",
                code: "// Print the VM folder tree of each datacenter with the VMs in each folder.\nvar lib = System.getModule(\"com.vmware.library.vc.folder\");\n\nfunction walk(folder, depth) {\n    var pad = new Array(depth * 2 + 1).join(\" \");\n    var vms = lib.getAllVirtualMachinesByFolder(folder);\n    System.log(pad + folder.name + \"/ (\" + vms.length + \" VM\" + (vms.length === 1 ? \"\" : \"s\") + \", \" +\n        lib.getAllVirtualMachinesByFolderIncludingSubFolders(folder).length + \" with subfolders)\");\n    vms.forEach(function (vm) {\n        System.log(pad + \"  \" + vm.name + (vm.config.template ? \" [template]\" : \"\"));\n    });\n    folder.childEntity.forEach(function (c) {\n        if (c.vimType === \"Folder\") walk(c, depth + 1);\n    });\n}\nVcPlugin.getAllDatacenters().forEach(function (dc) {\n    System.log(\"Datacenter \" + dc.name);\n    walk(dc.vmFolder, 1);\n});\nreturn VcPlugin.getAllVmFolders().length;\n"
            },
            {
                id: "lib-folder-path",
                title: "Create a folder path if missing",
                inputs: [
                    {
                        name: "folderPath",
                        value: "\"Production/Database/Archive\""
                    }
                ],
                code: "// Make sure a folder path like \"Projects/Acme/Prod\" exists under the\n// datacenter's VM folder, creating only the missing parts. Safe to re-run.\nvar lib = System.getModule(\"com.vmware.library.vc.folder\");\nvar folder = VcPlugin.getAllDatacenters()[0].vmFolder;\n\nfolderPath.split(\"/\").forEach(function (name) {\n    var next = null;\n    folder.childEntity.forEach(function (c) {\n        if (c.vimType === \"Folder\" && c.name === name) next = c;\n    });\n    if (next) {\n        System.log(\"exists:  \" + name);\n    } else {\n        next = lib.createFolder(folder, name);\n        System.log(\"created: \" + name);\n    }\n    folder = next;\n});\nreturn folder;\n"
            },
            {
                id: "lib-pool-usage",
                title: "Resource pool usage",
                code: "// Resource pool usage: VMs, running vCPU and memory per pool, with the\n// pool's path inside its cluster.\nvar pools = System.getModule(\"com.vmware.library.vc.resourcePool\").getAllResourcePool();\nvar rows = [\"pool,cluster,vms,runningVcpu,runningMemGB\"];\n\npools.forEach(function (p) {\n    var on = p.vm.filter(function (vm) { return vm.runtime.powerState.value === \"poweredOn\"; });\n    var cpu = 0, mem = 0;\n    on.forEach(function (vm) { cpu += vm.config.hardware.numCPU; mem += vm.config.hardware.memoryMB; });\n    rows.push([p.name, p.owner.name, p.vm.length, cpu, mem / 1024].join(\",\"));\n    System.log(p.owner.name + \" / \" + p.name + \": \" + p.vm.length + \" VM(s), \" + cpu + \" vCPU and \" + mem / 1024 + \" GB running\");\n});\nreturn rows.join(\"\\n\");\n"
            },
            {
                id: "lib-network-vms",
                title: "VMs on a port group",
                inputs: [
                    {
                        name: "label",
                        value: "\"pg-app-1010\""
                    }
                ],
                code: "// VMs connected to a port group, with their IPs: handy before changing\n// a VLAN or firewall rule.\nvar nets = System.getModule(\"com.vmware.library.vc.network\").getNetworksForLabel(label);\nif (!nets.length) throw new Error(\"No network called '\" + label + \"'\");\n\nvar list = [];\nnets.forEach(function (n) {\n    n.vm.forEach(function (vm) {\n        var ip = vm.guest.ipAddress || \"no IP\";\n        System.log(vm.name + \" (\" + vm.runtime.powerState.value + \"): \" + ip);\n        list.push(vm.name + \"=\" + ip);\n    });\n});\nSystem.log(list.length + \" VM(s) on \" + label);\nreturn list;\n"
            }
        ]
    },
    {
        group: "Server & elements",
        items: [
            {
                id: "config-element",
                title: "Configuration element",
                code: "var cat = Server.getConfigurationElementCategoryWithPath(\"Web/Settings\");\nvar ce = cat.configurationElements[0];\nce.attributes.forEach(function (a) {\n    System.log(a.name + \" = \" + a.value);\n});\nreturn ce.getAttributeWithKey(\"domain\").value;\n"
            },
            {
                id: "resource-element",
                title: "Resource element (JSON)",
                code: "var cat = Server.getResourceElementCategoryWithPath(\"Web/Templates\");\nvar re = cat.resourceElements.filter(function (r) { return r.name === \"vm-request.json\"; })[0];\nvar body = JSON.parse(re.getContentAsMimeAttachment().content);\nbody.name = \"web-03\";\nreturn JSON.stringify(body);\n"
            },
            {
                id: "rest",
                title: "REST call (canned response)",
                code: "var host = RESTHostManager.getHost(RESTHostManager.getHosts()[0]);\nvar req = host.createRequest(\"POST\", \"/networks/1/next-ip\", \"{}\");\nreq.contentType = \"application/json\";\nreq.setHeader(\"Accept\", \"application/json\");\nvar resp = req.execute();\nSystem.log(\"HTTP \" + resp.statusCode);\nvar ip = JSON.parse(resp.contentAsString).ip;\nreturn ip;\n"
            },
            {
                id: "locking",
                title: "LockingSystem",
                code: "var owner = \"run-\" + System.nextUUID();\nif (LockingSystem.lock(\"ip-allocation\", owner)) {\n    try {\n        System.log(\"Got the lock, allocating...\");\n    } finally {\n        LockingSystem.unlock(\"ip-allocation\", owner);\n    }\n}\n"
            },
            {
                id: "mock-action",
                title: "Call a mocked action",
                code: "// Define your own actions under Mocks > actions.\nvar s = System.getModule(\"com.example.utils\").toUpperSnake(\"vmPowerState\");\nreturn s;\n"
            },
            {
                id: "core-utils",
                title: "System utilities (formatting)",
                code: "// Formatting helpers; outputs match a real 9.1.1 server.\nSystem.log(System.formatBinaryValue(5368709120));          // 5.0G\nSystem.log(System.formatDuration(93784005, true, true));    // 1d 02h 03m 04.005s\nSystem.log(System.formatNumber(1234567.891, \"#,##0.00\"));  // 1,234,567.89\nSystem.log(System.compareVersionNumber(\"1.2.10\", \"1.2.9\")); // 3 (third part differs)\nSystem.log(System.extractFileNameWithoutExtension(\"/x/report.final.csv\"));\nSystem.log(System.formatDate(new Date(), \"EEE, d MMM yyyy HH:mm:ss Z\"));\nvar url = new URL(\"https://ipam.vmw.lab/api\");\nurl.addPath(\"/networks\");\nurl.addParameter(\"name\", \"app 1010\");\nreturn url.url;\n"
            }
        ]
    },
    {
        group: "Plug-ins (API catalog)",
        items: [
            {
                id: "pl-ssh",
                title: "SSH command (stubbed plug-in)",
                code: "// SSH plug-in from the API catalog. Plug-in classes without a hand-written mock are\n// stubs: each call writes \"[stub] Class.method() -> Type\" (tick \"debug lines\") and\n// returns a placeholder, so the script runs end to end without a real host.\nvar session = new SSHSession(hostName, \"root\");\nsession.connectWithPassword(password);\nsession.executeCommand(\"uname -a\", true);\nvar exitCode = session.exitCode;\nvar output = session.output;\nsession.disconnect();\n\nSystem.log(\"Ran on \" + session.host + \": exit code \" + exitCode + \", output '\" + output + \"'\");\nif (exitCode !== 0) throw new Error(\"Command failed on \" + hostName + \": \" + session.error);\nreturn output;\n",
                inputs: [
                    { name: "hostName", value: "\"linux-01.vmw.lab\"" },
                    { name: "password", value: "\"not-a-real-password\"" }
                ]
            },
            {
                id: "pl-ad-xml-mail",
                title: "AD lookup + XML + mail",
                code: "// Active Directory lookup, XML report and mail, all from the API catalog.\n// Open a class in the API Explorer (left) or right-click a class name here.\nvar users = ActiveDirectory.search(\"User\", userName);\nSystem.log(\"Users matching '\" + userName + \"': \" + users.length);\n\nvar doc = XMLManager.newDocument();\nvar root = doc.createElement(\"report\");\nroot.setAttribute(\"query\", userName);\nroot.setAttribute(\"matches\", String(users.length));\ndoc.appendChild(root);\nvar xml = XMLManager.getDocumentContent(doc);\n\nvar message = new EmailMessage();\nmessage.smtpHost = \"smtp.vmw.lab\";\nmessage.toAddress = \"ops@vmw.lab\";\nmessage.subject = \"AD report for \" + userName;\nmessage.addMimePart(xml, \"text/xml\");\nmessage.sendMessage();\n\nreturn message.subject;\n",
                inputs: [
                    { name: "userName", value: "\"jdoe\"" }
                ]
            }
        ]
    },
    {
        group: "Language & engine",
        items: [
            {
                id: "engine-info",
                title: "Which engine am I on?",
                code: "// What does this engine accept? Orchestrator 9.1 runs Rhino 1.9.1 in ES6 mode.\nSystem.log(typeof console === \"undefined\" ? \"no console object (use System.log)\" : \"console exists\");\ntry {\n    eval(\"var f = (a) => a * 2;\");\n    System.log(\"Arrow functions: supported\");\n} catch (e) {\n    System.log(\"Arrow functions: \" + e.message);\n}\ntry {\n    eval(\"var o = {}; var v = o?.a ?? 1;\");\n    System.log(\"Optional chaining and ??: supported\");\n} catch (e) {\n    System.log(\"Optional chaining and ??: \" + e.message);\n}\ntry {\n    eval(\"class K {}\");\n} catch (e) {\n    System.log(\"class: \" + e.message);\n}\n"
            },
            {
                id: "what-changed-91",
                java: true,
                title: "9.1 Java and file behaviour",
                code: "// Behaviour measured on a real Orchestrator 9.1.1. Needs \"Java access\" ticked.\nvar list = new java.util.ArrayList();\nSystem.log(\"ArrayList is a JS array: \" + Array.isArray(list) + \" (add() is \" + typeof list.add + \")\");\n\nvar map = new java.util.HashMap();\nSystem.log(\"HashMap class: \" + System.getObjectClassName(map));\n\ntry {\n    new Command(\"echo hi\").execute(true);\n    System.log(\"Command ran (mocked; nothing executes in the browser)\");\n} catch (e) {\n    System.warn(\"Command: \" + e.message);\n}\n\ntry {\n    var r = new FileReader(\"/etc/hosts\");\n    r.open();\n} catch (e) {\n    System.warn(\"FileReader: \" + e.message);\n}\n\nvar tmp = System.appendToPath(System.getTempDirectory(), \"report.txt\");\nvar f = new File(tmp);\nf.write(\"first\");\nf.write(\"second\");          // write() replaces the content\nvar reader = new FileReader(tmp);\nreader.open();\nSystem.log(\"File now holds: \" + reader.readAll());\nreader.close();\nreturn System.formatBinaryValue(4718592) + \", v\" + System.compareVersionNumber(\"9.1.1\", \"9.0.0\");\n"
            },
            {
                id: "engine-912",
                title: "9.1.2 engine rules",
                code: "// Orchestrator 9.1.2 engine rules, as read from a real server. Pick 9.1.\n// Untick \"Java access\" first, then tick it and run again.\nSystem.log(\"java global: \" + typeof java + \" (allow-native-object \" + (typeof java === \"undefined\" ? \"false\" : \"true\") + \")\");\n\n// SafeJSON: a circular reference no longer throws.\nvar node = { name: \"web-01\" };\nnode.self = node;\nSystem.log(\"JSON.stringify: \" + JSON.stringify(node));\n\n// js-io-rights.conf decides what the File classes may touch.\nSystem.log(\"Can write /usr/lib/vco: \" + new File(\"/usr/lib/vco/x.txt\").canWrite() + \", can write /var/run/vco: \" + new File(\"/var/run/vco/x.txt\").canWrite());\ntry {\n    new File(\"/etc/vco/notes.txt\").write(\"x\");\n} catch (e) {\n    System.warn(\"File.write: \" + e.message);\n}\n\nSystem.log(\"Intl: \" + typeof Intl);\nvar o = { class: \"reserved words work as property names\" };\nreturn o.class;\n"
            },
            {
                id: "modern-js",
                title: "Modern JavaScript on 9.1",
                code: "// ES6 that Orchestrator 9.1 parses (an 8.x server would not).\nconst vms = VcPlugin.getAllVirtualMachines();\nconst on = vms.filter(vm => vm.runtime.powerState.value === \"poweredOn\");\nconst byName = new Map(on.map(vm => [vm.name, vm.config.hardware.numCPU]));\n// Note: for (const [k, v] of ...) is a syntax error on 9.1; use let (or var) there.\nfor (let [name, cpu] of byName) {\n    System.log(`${name}: ${cpu} vCPU`);\n}\n// Array spread works too: [...byName.keys()]. Spread in a call, f(...args), does not.\nreturn Array.from(byName.keys());\n"
            },
            {
                id: "java-util",
                java: true,
                title: "java.util and the class shutter",
                code: "// With \"Java access\" on, java.util classes load and are converted like on the server:\nvar map = new java.util.HashMap();     // becomes an Orchestrator Properties object\nmap.put(\"vm\", \"web-01\");\nSystem.log(\"get: \" + map.get(\"vm\") + \", class: \" + System.getObjectClassName(map));\nSystem.log(\"property access: \" + map.vm);\n\nvar list = new java.util.ArrayList();  // becomes a JavaScript array\nSystem.log(\"ArrayList is an array: \" + Array.isArray(list));\n\n// Untick \"Java access\" (the server default, allow-native-object = false) and run again:\n// java, Packages and JavaImporter no longer exist.\nreturn typeof java;\n"
            },
            {
                id: "e4x",
                title: "E4X (XML)",
                code: "var xml = <vms>\n  <vm name=\"web-01\" cpu=\"2\"/>\n  <vm name=\"db-01\" cpu=\"8\"/>\n</vms>;\nfor each (var vm in xml.vm) {\n    System.log(vm.@name + \" has \" + vm.@cpu + \" vCPU\");\n}\nreturn xml.vm.length();\n"
            },
            {
                id: "for-each",
                title: "for each...in (JS 1.6)",
                code: "var total = 0;\nfor each (var vm in VcPlugin.getAllVirtualMachines()) {\n    total += vm.config.hardware.numCPU;\n}\nreturn total;\n"
            }
        ]
    },
    {
        group: "From cloudblogger",
        items: [
            {
                id: "cb-first-class",
                title: "First-class functions & closures",
                code: "// CB10099: functions are values — pass them, return them, keep private state.\nfunction performOperation(a, b, cb) {\n    cb(a + b);\n}\nperformOperation(2, 3, function (result) {\n    System.log(\"The result of the operation is \" + result);\n});\n\nvar next = (function () {\n    var counter = 0;          // private\n    return function () { return ++counter; };\n})();\nSystem.log(next()); // 1\nSystem.log(next()); // 2\n"
            },
            {
                id: "cb-classes",
                title: "Custom class without `class`",
                code: "// CB10099: `class` is a reserved word in Orchestrator, so use constructors + prototypes.\nfunction Person(name, isDeveloper) {\n    this.name = name;\n    this.isDeveloper = isDeveloper || false;\n}\nPerson.prototype.writesCode = function () {\n    System.log(this.name + (this.isDeveloper ? \" writes code\" : \" does not write code\"));\n};\nnew Person(\"Bob\", true).writesCode();\nnew Person(\"Alice\").writesCode();\n\n// Properties four ways\nvar o = {};\no.a = 1;\no[\"b\"] = 2;\nObject.defineProperty(o, \"c\", { value: 3, enumerable: true });\nObject.defineProperties(o, { d: { value: 4, writable: false, enumerable: true } });\no.d = 99;               // ignored: not writable\nreturn JSON.stringify(o);\n"
            },
            {
                id: "cb-scope",
                title: "Labels, with, bind, __proto__",
                code: "// CB10099 snippets that behave the same on both engines.\nvar str = \"\";\nloop1:\nfor (var i = 0; i < 5; i++) {\n    if (i === 1) continue loop1;\n    str += i;\n}\nSystem.log(str); // 0234\n\nvar box = { dimensions: { width: 2, height: 3, length: 4 } };\nwith (box.dimensions) {\n    var volume = width * height * length;\n}\nSystem.log(volume); // 24\n\nvar mod = { x: 42, getX: function () { return this.x; } };\nvar unbound = mod.getX;\nSystem.log(unbound());           // undefined\nSystem.log(unbound.bind(mod)()); // 42\n\nvar p = { a: 1, b: 2, __proto__: { b: 3, c: 4 } };\nSystem.log([p.a, p.b, p.c, p.d].join()); // 1,2,4,\n"
            },
            {
                id: "cb-java-array",
                title: "JS → Java array limitation",
                code: "// vCenter data objects convert a JS array to a fixed-size Java array on assignment.\nvar spec = new VcVirtualMachineConfigSpec();\nspec.deviceChange = [];\nspec.deviceChange[0] = new VcVirtualDeviceConfigSpec();\nSystem.log(\"assign, then push by index: \" + spec.deviceChange[0]);   // undefined\n\n// Workaround: build the array locally, then assign it once.\nvar changes = [];\nchanges[0] = new VcVirtualDeviceConfigSpec();\nspec.deviceChange = changes;\nSystem.log(\"build locally, then assign: \" + spec.deviceChange[0]);  // VcVirtualDeviceConfigSpec\n"
            },
            {
                id: "cb-dates",
                title: "Date and time",
                code: "System.log(\"now (ms): \" + System.getCurrentTime());\n\nvar d1 = System.getDateFromFormat(\"2019-01-01T01:45:00.100\", \"yyyy-MM-dd'T'HH:mm:ss.SSS\");\nvar d2 = System.getDateFromFormat(\"20-Apr-2025 11:09:21\", \"dd-MMM-yyyy' 'HH:mm:ss\");\nvar d3 = System.getDateFromFormat(\"2023-05-08T16:58:34Z\", \"yyyy-MM-dd'T'HH:mm:ss'Z'\");\n[d1, d2, d3].forEach(function (d) {\n    System.log(System.formatDate(d, \"dd MMM yyyy HH:mm:ss\") + \"  |  \" + d.toISOString());\n});\n\nvar days = Math.round((d2.getTime() - d1.getTime()) / 86400000);\nreturn days + \" days between d1 and d2\";\n"
            },
            {
                id: "cb-serialization",
                title: "Serialization: XML, functions, this",
                code: "// System.log(this) is not the Rhino global object in Orchestrator:\nSystem.log(this);   // [object Object]\n\n// XML is not serialized between workflow elements, so return a string.\nvar vmXml = <vm name=\"web-01\"/>;\nSystem.log(\"as string: \" + vmXml.toXMLString());\n\n// Returning the XML object itself shows the NOTE below the return value.\nreturn vmXml;\n"
            }
        ]
    }
];
