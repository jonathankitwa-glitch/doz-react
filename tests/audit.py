# Vérification indépendante : bilans matière physiques en fractions exactes, sans reprendre les formules de l'app.
import random,json,subprocess
from fractions import Fraction as Q
random.seed(2027);fr=lambda q,d:str(round(float(q),d)).replace('.',',')
cases=[]
for _ in range(20000):
    ml=random.randint(5,5000);s=Q(random.randint(10,1200),10);gl=Q(random.randint(1,12000),10);F=Q(random.randint(1500,4500),10)
    # grammes de réactif distribués en une heure / tonnes alimentées en une heure
    g=Q(ml,1000)*gl*(Q(3600)/s);dose=g/F
    # usine fictive : masses de métal réparties entre concentré et rejets
    C=F*Q(random.randint(20,300),1000);T=F-C
    mF=F*Q(random.randint(50,600),10000);rec=Q(random.randint(500,980),1000);mC=mF*rec;mT=mF-mC
    gF=F*Q(random.randint(200,4000),10000);ent=Q(random.randint(1,150),1000);gC=gF*ent
    cases.append(dict(ml=str(ml),s=fr(s,1),gl=fr(gl,1),F=fr(F,1),dose=float(dose),C=float(C),Fn=float(F),f=float(mF/F*100),c=float(mC/C*100),r=float(mT/T*100),gf=float(gF/F*100),gc=float(gC/C*100),pull=float(C/F*100),rec=float(rec*100),dep=float((1-ent)*100)))
json.dump(cases,open('/tmp/cases.json','w'))
js='''const C=require(''+process.cwd()+'/calc.js'),a=require('/tmp/cases.json');let w={};const e=(k,x,y)=>w[k]=Math.max(w[k]||0,Math.abs(x/y-1));
for(const q of a){const n=C.num,d=C.dose(n(q.ml),n(q.s),n(q.gl),n(q.F));e('dose',d,q.dose);e('volume',C.volume(d,n(q.s),n(q.gl),n(q.F)),+q.ml);e('mass pull',C.pull(q.C,q.Fn),q.pull);e('recuperation',C.recovery(q.f,q.c,q.r),q.rec);e('recuperation par pull',C.recoveryByPull(q.f,q.c,q.pull),q.rec);e('pull par teneurs',C.pullByGrades(q.f,q.c,q.r),q.pull);e('depression',C.depression(q.gf,q.gc,q.pull),q.dep)}
console.log(a.length,'cas, plus grand ecart relatif',w);if(Object.values(w).some(x=>!(x<1e-9)))process.exit(1)'''
print(subprocess.run(['node','-e',js],capture_output=True,text=True))
