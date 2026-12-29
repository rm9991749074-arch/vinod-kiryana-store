const $=s=>document.querySelector(s);
async function api(url,opts={}){const r=await fetch(url,{...opts,headers:{"Content-Type":"application/json",...(opts.headers||{})}});let d={};try{d=await r.json()}catch{}if(!r.ok)throw Error(d.error||"Request failed");return d}
function showDash(){ $("#login").hidden=true;$("#dashboard").hidden=false;loadProducts(); }
$("#loginForm").addEventListener("submit",async e=>{e.preventDefault();const f=new FormData(e.target);try{await api("/api/admin/login",{method:"POST",body:JSON.stringify({username:f.get("username"),password:f.get("password")})});showDash()}catch(err){$("#loginMsg").textContent=err.message}});
$("#logout").onclick=async()=>{await api("/api/admin/logout",{method:"POST"});location.reload()};
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));$("#productsTab").hidden=b.dataset.tab!=="products";$("#ordersTab").hidden=b.dataset.tab!=="orders";if(b.dataset.tab==="orders")loadOrders()});
function resetForm(){
  const form = document.querySelector("form#productForm");

  if (!form) {
    alert("Product form नहीं मिला!");
    return;
  }

  HTMLFormElement.prototype.reset.call(form);

  form.querySelector('[name="id"]').value = "";
  form.querySelector('[name="in_stock"]').checked = true;
  $("#productMsg").textContent = "";
}

$("#reset").onclick = resetForm;

$("#productForm").onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target),id=f.get("id");const data={name:f.get("name"),price:Number(f.get("price")),category:f.get("category"),unit:f.get("unit"),description:f.get("description"),image_url:f.get("image_url"),in_stock:f.get("in_stock")==="on"};try{await api(id?"/api/admin/products/"+id:"/api/admin/products",{method:id?"PUT":"POST",body:JSON.stringify(data)});$("#productMsg").textContent="सामान सेव हो गया।";resetForm();loadProducts()}catch(err){$("#productMsg").textContent=err.message}};
async function loadProducts(){try{const list=await api("/api/products");$("#productList").innerHTML=list.map(p=>`<div class="item"><div><b>${esc(p.name)}</b><small>₹${p.price} · ${esc(p.category||"")} · ${p.in_stock?"स्टॉक में":"स्टॉक खत्म"}</small></div><div><button data-edit="${p.id}">Edit</button><button class="secondary" data-del="${p.id}">Delete</button></div></div>`).join("")||"अभी कोई सामान नहीं है।";document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>editProduct(list.find(p=>p.id==b.dataset.edit)));document.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{if(confirm("क्या यह सामान हटाना है?")){await api("/api/admin/products/"+b.dataset.del,{method:"DELETE"});loadProducts()}})}catch(e){$("#productList").textContent=e.message}}
function editProduct(p){const f=$("#productForm");for(const k of ["id","name","price","category","unit","description","image_url"])f.elements[k].value=p[k]??"";f.elements.in_stock.checked=p.in_stock;window.scrollTo({top:0,behavior:"smooth"})}
async function loadOrders(){try{const list=await api("/api/admin/orders");$("#ordersList").innerHTML=list.map(o=>`<div class="order"><div><b>Order #${o.id} · ${esc(o.customer_name)}</b><small>${esc(o.phone)} · ${esc(o.fulfillment)} · ₹${o.total}</small>
<small>Payment: ${esc(o.payment_method || "Cash on Delivery")}</small><small>${(o.items||[]).map(i=>esc(i.name)+" × "+i.quantity).join(", ")}</small></div><select data-status="${o.id}">${["नया","पुष्टि","तैयार","डिलीवर","रद्द"].map(s=>`<option ${o.status===s?"selected":""}>${s}</option>`).join("")}</select></div>`).join("")||"अभी कोई ऑर्डर नहीं है।";document.querySelectorAll("[data-status]").forEach(s=>s.onchange=async()=>{await api("/api/admin/orders/"+s.dataset.status,{method:"PATCH",body:JSON.stringify({status:s.value})})})}catch(e){$("#ordersList").textContent=e.message}}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
api("/api/admin/me").then(showDash).catch(()=>{});
